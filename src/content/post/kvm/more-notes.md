---
title: "Getting started with Kernel-based Virtual Machine (KVM)"
publishDate: "2026-12-10"
# updatedDate: "2026-M-D"
description: "Everything is derived from KVM source code v7.2.6 and Intel SDM (x86_64), Volume 3, Order Number: 325384-092US, June 2026."
tags: [ linux-kvm, intel-sdm ]
draft: true
---

# Premise

Suppose I want to run another OS on the existing hardware next to the primary OS. It is not possible due to the environment mismatch. An OS kernel expects a ring 0 environment, while a Linux process normally runs in ring 3.

How about creating an environment where an OS kernel can execute as a normal process? Basically, we have to create a virtualized version of the machine environment possible given the available hardware resources. That's what a virtual machine is.

Historically, this was achieved with software emulation. However, it incurs huge performance overhead. That's why, virtualization support was baked in the processor itself. This significantly reduced the performance overhead. It is what allows us to run VMs with near-native performance.

A KVM-based virtual machine running on an Intel x86_64 processor is a machine environment created by the Linux kernel and a userspace virtual machine monitor (VMM) in software using the virtualization features present in an x86 processor.
> *Together, we call the VMM and KVM a hypervisor.*

While this environment is primarily designed to run operating systems as standard Linux processes, it is not limited to it.

This environment is configurable, so the sophistication level depends on the purpose the VM is created for. For example, running an OS kernel demands essentially the whole machine environment, while a toy demonstration executing a `hlt` instruction requires only a tiny set of features.

With hardware virtualization, the code that executes in a virtual machine is not emulated. It runs directly on the physical processor, without any intervention. That's how we get "near-native" performance.

To really understand what a virtual machine is, and everything downstream, we have to understand these "virtualization features" in an x86 processor.

# The Hardware Features

## VMX Operation

Normally a processor has 4 privilege levels, called rings. Ring 0 has the highest privilege, where the OS kernel runs, and ring 3 has the lowest privilege level, where normal userspace apps run.

The first addition that was made to support virtualization was adding a new mode of operation, called the "***VMX operation***".

"VMX operation" is not the default execution mode of an x86 processor. The `VMXON` instruction toggles a bit in the `CR4` register to enable it. However, there is no bit that determines whether the processor is in VMX root mode or VMX non-root mode, which is intentional so that the code running inside a VM can't figure it out.
> *Before executing the `VMXON` instruction, an aligned 4 KiB region, called the **VMXON region**, must be allocated and passed to the `VMXON` instruction as an argument.*
> 
> *It is one per physical CPU and the physical processor uses it internally to support the VMX operation mode.*

The processor enters this mode only when the first VM is created, and leaves it when the last VM is torn down, using the `VMXOFF` instruction.
> VET IT, ESPECIALLY THE TORN DOWN CLAIM.

In this mode, the execution context is divided into "***VMX root mode***" and "***VMX non-root mode***", and the rings are duplicated for each.

The host runs in VMX root mode, consequently, the VMM runs in VMX root mode as well. However, the VMM runs in ring 3 of the VMX root mode, as it is a userspace program.

The code inside the virtual machine runs in VMX non-root mode. As discussed previously, the sophistication of the code decides whether it runs in ring 0 or 3.

The code that runs in a virtual machine is commonly called "guest code".

``` {no-read-time}
VMX Root Mode                     VMX Non-Root Mode
   Ring 0 (Host Kernel)                Ring 0 (Guest Kernel)
   Ring 1                              Ring 1       
   Ring 2                              Ring 2       
   Ring 3 (Host Userspace)             Ring 3 (Guest Userspace)
```

## VM Transitions

The unprivileged instructions in the guest code execute directly on the physical processor. When a privileged instruction is encountered, the guest transitions into its ring 0. From there, it transitions into host's ring 0. This is called a "***VM-exit***".

Certain VM exits are handled by KVM itself. The KVM driver resolves the issue and hands control back to the guest.

Other VM exits require VMM intervention, in which case, the control flows back to host's ring 3.
  - It might require another ring 0 transition depending on the operation.
  - Once the issue is resolved, the control flows back to host's ring 0, which hands it over to the guest's ring 0 and the execution resumes.

When the control flows back to the guest, it is called a "***VM-entry***".

Therefore, transitions into the 
  - VMX non-root operation are called VM-entries.
  - VMX root operation are called VM-exits.

## Virtual Processor

We have a physical processor, which have multiple cores (or threads). Each core (or thread) is called a logical processor.

A virtual machine gets virtual processors (or vCPUs), which are conceptually equivalent to a logical processor.

From the perspective of the host Linux Kernel, a vCPU is just a thread that is scheduled on a logical processor. Multiple vCPUs could be scheduled on the same logical processor.

A vCPU is represented by two structures, `struct kvm_vcpu` and `struct vcpu_vmx`.

## The VMCS Region

The VMX non-root operation and the VM transitions are facilitated by a data structure, called the "***virtual machine control structure (VMCS)***". It influences the behavior of the physical processor in the VMX non-root operation.

The VMCS region exists per vCPU. At any instant, only one VMCS region (or vCPU) is active on a given logical processor.

To know all the VMCS that are currently associated with a particular logical CPU, there is a per-logical-cpu doubly-linked list defined in [arch/x86/kvm/vmx/vmx.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n596), called `loaded_vmcss_on_cpu`.

There are two instruction that initiate a VM entry.
  1. `VMLAUNCH` is used when the VM is entered for the first time.
  2. `VMRESUME` is used when the VM is entered subsequently.

In Intel's terminology, when the launch state is "clear", `VMLAUNCH` is used, and `VMRESUME` is used when the launch state is "launched".

---

The VMCS region spans a maximum of 4 KiB. However, the exact size is implementation-specific and can be determined using the `IA32_VMX_BASIC` MSR.

  - The first 8 bytes store the *revision identifier* and *abort indicator*. It is not relevant for now.
  - The rest of the VMCS is used to control the VMX non-root operation and the VMX transitions.

It is represented by `struct vmcs`, which is defined in [*arch/x86/include/asm/vmx.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/include/asm/vmx.h?h=v7.2.12).

```c {no-read-time}
/* arch/x86/include/asm/vmx.h */
struct vmcs_hdr {
  u32 revision_id:31;
  u32 shadow_vmcs:1;
};

struct vmcs {
  struct vmcs_hdr hdr;
  u32    abort;
  char   data[];
};
```
> *`data[]` is a flexible array member here whose size is determined at runtime, based on the extra memory that has been allocated.*

For the sake of completeness, there are two types of VMCS: ordinary VMCS and shadow VMCS. What we are studying is ordinary VMCS. Shadow VMCS aren't relevant yet.

The VMCS data is logically divided into six groups.
  1. Guest-state area.
  2. Host-state area.
  3. VM-execution-control fields.
  4. VM-exit control fields.
  5. VM-entry control fields.
  6. VM-exit information fields.

> *The VM-execution control fields, the VM-exit control fields, and the VM-entry control fields are sometimes collectively referred to as VMX controls.*

---

Let's explore these fields. But remember, most of them are simply not relevant yet, so consider this as a brief overview.

### Guest State Area

Processor state inside the VM is saved here upon a VM exit and restored on VM entry. It includes guest register state and non-register state.
> *However, non-register state is irrelevant right now, so skipped.*

1. Control registers `CR0`, `CR3`, and `CR4`.
2. Debug register `DR7`.
3. Stack pointer register (`RSP`).
4. Instruction pointer register (`RIP`).
5. Flags register (`RFLAGS`).
6. Segment registers.
7. Interrupt descriptor table register (`IDTR`).
8. Global descriptor table register (`GDTR`).
9. Various machine-specific registers (MSRs).
10. The shadow stack pointer register (`SSP`).
11. The `SMBASE` register.

> *We can notice that RAX, RBX, RCX, RDX, RSI, RDI, RBP, and R8-R15 are missing from the list. These registers are stored within the vCPU. I am not sure why.*

### Host State Area

Processor state of the host is saved here upon a VM entry and restored on VM exit.

1. Control registers `CR0`, `CR3`, and `CR4`.
2. Stack pointer register (`RSP`).
3. Instruction pointer register (`RIP`).
4. Flags register (`RFLAGS`).
5. Segment registers.
6. The shadow stack pointer register (`SSP`).
7. Interrupt descriptor table register (`IDTR`).
8. Global descriptor table register (`GDTR`).
9. Various machine-specific registers (MSRs).

> *What about RAX, RBX, RCX, RDX, RSI, RDI, RBP, and R8-R15? It is discussed later.*

### VM-Execution-Control Fields

The VM-execution control fields govern VMX non-root operation. They are divided into:

  1. **Pin-Based VM-Execution Controls** governs the handling of asynchronous events.
  2. **Processor-Based VM-Execution Controls** governs the handling of synchronous events. They are divided in primary, secondary and tertiary.
  3. **Exception Bitmap** is a 32-bit field that contains one bit for each exception. When an exception occurs, its vector is used to select a bit in this field. If the bit is 1, the exception causes a VM exit. If the bit is 0, the exception is delivered normally using the exception's vector.
  4. **I/O-Bitmap Addresses**.
  5. **Time-Stamp Counter Offset and Multiplier**.
  6. **Guest/Host Masks and Read Shadows for CR0 and CR4**.
  7. **CR3-Target Controls**.
  8. **Controls for APIC Virtualization**.

> *Most of them are irrelevant at this stage, but remember processor-based vm-execution controls. We will talk about it soon.*

### VM-Exit Control Fields

The VM-exit control fields govern the behavior of VM exits.

### VM-Entry Control Fields

The VM-entry control fields govern the behavior of VM entries.

### VM-Exit Information Fields

The VMCS contains a section of fields that contain information about the most recent VM exit.

## Address Translation (EPT)

[TODO]

---

That covers the hardware foundations we need. Now it's time to step into KVM.

The workflow usually starts with opening the `/dev/kvm` device file, followed by issuing different `ioctl` calls.
> *If you want to know more about it, you can check out this [text](https://aggrawal-ankur.github.io/posts/kvm/dev-kvm/).*

But we don't know what happens when the kvm drivers are initialized. That's where we will start our journey.

# The initialization of The KVM Drivers

On x86, we have a general `kvm.ko` module and a vendor specific module, i.e. `kvm_amd.ko` for AMD x86 and `kvm_intel.ko` for Intel x86 processors.

The `kvm.ko` module contains the generic KVM and x86 code, while `kvm_amd.ko` and `kvm_intel.ko` modules contain AMD and Intel specific code, respectively.

The initialization of these modules start with `vt_init()`, which is registered as the entrypoint in [*/arch/x86/kvm/vmx/main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/main.c?h=v7.2.12#n1088).

```c {no-read-time}
/* /arch/x86/kvm/vmx/main.c */
module_init(vt_init);
```

It calls `vmx_init()`, followed by `kvm_init()`, which are the entrypoints in the `kvm_intel.ko` and `kvm.ko` drivers, respectively.
  - `vmx_init()` is defined in [*arch/x86/kvm/vmx/vmx.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n8813).
  - `kvm_init()` is defined in [*virt/kvm/kvm_main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12#n6503).

Let's see what gets initialized in each of the drivers.

## vmx_init()

Most modern x86 processors support hardware virtualization, i.e. Intel VT-x or AMD-V. But Linux is compatible with older versions of the x86 processors, which might not have it. Moreover, even if a processor supports it, it is not mandatory to be enabled.

That's why the function starts by checking whether the CPU supports hardware virtualization. If the processor supports it, it checks if the feature is enabled. It calls `kvm_is_vmx_supported()`, which uses the `CPUID` instruction to determine this. If `CPUID.01H:ECX.VMX[5] = 1`, then hardware virtualization, i.e. the "***VMX operation mode***", is supported and available to use.

If hardware-virtualization is enabled, `setup_vmcs_config()` is called, which uses machine-specific registers (MSRs) to determine certain attributes and builds the global VMCS configuration, i.e. `struct vmcs_config`, which is a structure of bitmasks that is used to initialize a VMCS on-demand.
> *`struct vmcs_config` is defined in [arch/x86/kvm/vmx/capabilities.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/capabilities.h?h=v7.2.12#n53).*
> 
> *`setup_vmcs_config()` is defined in [arch/x86/kvm/vmx/vmx.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n2732).*

As discussed, `kvm.ko` is generic, so it is unaware of x86 vendor-specific (Intel/AMD) code. `kvm_x86_vendor_init()`, which is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n9623), is called to bridge this gap.
> *It does a lot of things, but they aren't relevant yet.*

Next, the `loaded_vmcss_on_cpu` linked list is initialized for each logical processor.

---

*Note that there are three more functions, i.e. `hv_init_evmcs()`, `pi_init_cpu` and `vmx_setup_l1d_flush`. They are skipped because they are not relevant at this stage.*

## kvm_init()

The primary highlight of this function is `misc_register()`, which registers the device file for the KVM drivers in `devtmpfs`.
> *If you want to know more about this, you can check out this [text](https://aggrawal-ankur.github.io/posts/kvm/dev-kvm/).*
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

*The remaining things aren't much relevant at this stage, so skipped.*

---

That was all about the initialization of the KVM drivers. Let's create a virtual machine and understand KVM's terminology.

# A Simple Virtual Machine

As discussed, a KVM-based virtual machine on an x86 processor is simply a machine environment where guest code runs.

This machine environment is constructed using several data structures and host memory. Everything else like threads and scheduling, etc, are inherited from the host Linux kernel.

Running a virtual machine is simply about putting the processor in the VMX non-root mode, setting the instruction pointer to the guest code, start and don't stop until the code is finished, or we have encountered a condition that the guest can't resolve on its own.
