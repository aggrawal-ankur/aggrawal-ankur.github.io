---
title: "Getting started with Kernel-based Virtual Machine (KVM)"
publishDate: "2026-12-10"
# updatedDate: "2026-M-D"
description: "Everything is about KVM source code v7.2.6 and Intel x86_64 processors."
tags: [ linux-kvm, intel-sdm ]
draft: true
---

# Premise

Suppose we want to run another OS on the existing hardware along side the primary OS. We can not do that because of the mismatch in the environment. An OS kernel expects a ring 0 environment, while a normal Linux process's default environment is ring 3.

How about creating an environment where an OS kernel can execute as a normal process? Basically, we have to create a virtualized version of the machine environment possible, given the available hardware resources. That's what a virtual machine is.

Historically, this was achieved with software emulation. However, it incurs huge performance overhead. That's why, virtualization support was baked in the processors themselves. This significantly reduced the performance overhead. It is what allows us to run VMs with near-native performance.

A KVM-based virtual machine running on an Intel x86_64 processor is a machine environment created by the Linux kernel and a userspace virtual machine monitor (VMM) in software using the virtualization features present in an x86 processor. Together, we call the VMM and KVM a hypervisor.

This environment is configurable, so the sophistication level depends on the purpose the VM is created for. For example, a toy demonstration executing a `hlt` instruction requires only a tiny set of features, while running a full OS kernel demands essentially everything.

With hardware virtualization, the code that executes in a virtual machine is not emulated. It runs directly on the physical processor, without any intervention. That's how we get "near-native" performance.

To really understand what a virtual machine is, and everything downstream, we have to understand these "virtualization features" that are baked in an x86 processor.

# The Hardware Support

## VMX Operation

Normally a processor has 4 privilege levels, called rings, i.e., 0-3. Ring 0 has the highest privilege, and ring 3 has the lowest.

The first addition that was made to support virtualization was adding a new mode of operation, called the "***VMX operation***".

"VMX operation" is not the default execution mode of an x86 processor. The `VMXON` instruction toggles a bit in the `CR4` register to enable it.

The processor enters this mode only when the first virtual machine is created, and leave it when the last virtual machine is torn down, using the `VMXOFF` instruction.
> VET IT, ESPECIALLY THE TORN DOWN CLAIM.

In this mode, the execution context is divided into "***VMX root mode***" and "***VMX non-root mode***", and the rings are duplicated for each.

The host runs in VMX root mode, consequently, the VMM runs in VMX root mode as well. However, the VMM runs in ring 3 of the VMX root mode, as it is a userspace program.

The code inside the virtual machine runs in VMX non-root mode. As discussed previously, the sophistication of the pursuit decides whether the code runs in ring 0 or ring 3.

If the code inside a virtual machine is for an OS, it's kernel would run in ring 0, while the userspace applications would run in ring 3, as they would in a normal non-virtualized environment. When a privileged task is observed, it propagates to the ring 0 in the virtual machine, then it is detected by the VMM with the help of certain hardware features, the VMM propagates the request to the host's ring 0, where it is handled. The control is given back to the virtual machine, and the execution continues.

The code that runs in a virtual machine is called "guest code".

``` {no-read-time}
VMX Root Mode                     VMX Non-Root Mode
   Ring 0 (Host Kernel)                Ring 0 (Guest Kernel)
   Ring 1                              Ring 1       
   Ring 2                              Ring 2       
   Ring 3 (Host Userspace)             Ring 3 (Guest Userspace)
```

## VM Transitions

The unprivileged instructions in the guest code execute directly on the physical processor. When a privileged instruction is encountered, the guest transitions into its ring 0. From there, it transitions into host's ring 0. This is called a "***VM-exit***".

Certain VM exits are handled by KVM itself. In these cases, the KVM driver resolves the issue and hands control back to the guest.

Other VM exits require VMM intervention. In these cases, the control flows back to host's ring 3.
  - It might require another ring 0 transition depending on the operation.
  - Once the issue is resolved, the control flows back to host's ring 0, which hands it over to the guest's ring 0 and the execution resumes.

When the control flows back to the guest, it is called a "***VM-entry***".

Therefore, transitions into the 
  - VMX non-root operation are called VM-entries.
  - VMX root operation are called VM-exits.

---

We open the `/dev/kvm` file and start issuing `ioctl` calls. But there is something that happens before it. That's where we will start our journey.

# The initialization of The KVM Drivers

The story starts with the initialization of the kvm drivers in memory. On x86, we have a general `kvm.ko` driver and a vendor specific driver, i.e. `kvm_amd.ko` for AMD x86 and `kvm_intel.ko` for Intel x86 processors.

The `kvm.ko` driver contains the generic KVM and x86 code, while `kvm_amd.ko` and `kvm_intel.ko` modules contain AMD and Intel specific code, respectively.

The initialization of these drivers start with `vt_init()`, which is registered as the entrypoint in [*/arch/x86/kvm/vmx/main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/main.c?h=v7.2.12#n1088).

It calls `vmx_init()`, followed by `kvm_init()`, which are the entrypoints in the `kvm_intel.ko` and `kvm.ko` drivers, respectively.
  - `vmx_init()` is defined in [*arch/x86/kvm/vmx/vmx.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n8813).
  - `kvm_init()` is defined in [*virt/kvm/kvm_main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12#n6503).

Let's explore what gets initialized in the KVM drivers.

## vmx_init()

Most modern x86 processors support hardware virtualization, i.e. Intel VT-x or AMD-V. But Linux is compatible with older versions of the x86 processors, which might not have it. Moreover, even if a processor supports it, it is not mandatory to be enabled.

That's why the function starts by checking if the CPU supports virtualization. On supported x86 processors, it is effectively about checking if the feature is enabled or not. It calls `kvm_is_vmx_supported()`, which uses the `CPUID` instruction to determine this.

If hardware-virtualization is available and enabled, `setup_vmcs_config()` is called, which uses machine-specific registers (MSRs) to determine certain attributes and builds the global VMCS configuration, i.e. `vmcs_config`, which is a structure of bitmasks that is used to initialize a VMCS on-demand.
> *It is defined in [arch/x86/kvm/vmx/capabilities.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/capabilities.h?h=v7.2.12#n53).*
> GIVE AN EXAMPLE OF THAT HAPPENING LATER IN THE VCPU INIT PHASE.

As discussed, `kvm.ko` is generic, so it is unaware of x86 vendor-specific (Intel/AMD) code. `kvm_x86_vendor_init()`, which is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n9623), is called to bridge this gap.
> *It does a lot of things, but they aren't relevant yet.*

A virtual machine can have multiple vCPUs, and each vCPU has a VMCS structure. A vCPU is just a thread that is scheduled on a physical processor. To know all the vmcs that are currently associated with a particular physical CPU, there is a per-cpu data structure defined in [arch/x86/kvm/vmx/vmx.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n596), called `loaded_vmcss_on_cpu`. This list is initialized as the next thing.
> EXPLAIN THIS LATER BY PAIRING IT WITH SDM AND DEFER EXPLAINING IT HERE. ONLY MENTION ITS EXISTENCE.

---

***Please note that there are three more functions, i.e. `hv_init_evmcs()`, `vmx_setup_l1d_flush`, and `pi_init_cpu`. They are skipped because they are not relevant at this level.***

## kvm_init()

The primary highlight of this function is `misc_register()`, which registers the device file for the KVM driver in `devtmpfs`.
> *If you want to know more about this, you can checkout this [text](https://aggrawal-ankur.github.io/posts/kvm/dev-kvm/).*
```c
/* virt/kvm/kvm_main.c */
/*
  * Registration _must_ be the very last thing done, as this exposes
  * /dev/kvm to userspace, i.e. all infrastructure must be setup!
  */
r = misc_register(&kvm_dev);
if (r) {
  pr_err("kvm: misc device register failed\n");
  goto err_register;
}
```

Everything else is not much relevant at this level, so skipped.

---

This part is basically invisible to us, as it has already happened, even before the device file is opened for the first time. However, it lays the foundation for everything else. The stuff that we have skipped is not "less important", just not relevant to a beginner. The names are too deep and tangled to understand.
