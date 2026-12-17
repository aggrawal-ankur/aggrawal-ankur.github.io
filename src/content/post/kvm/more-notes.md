---
title: "Getting started with Kernel-based Virtual Machine (KVM)"
publishDate: "2026-12-10"
# updatedDate: "2026-M-D"
description: "Everything is derived from KVM source code v7.2.6 and Intel SDM (x86_64), Volume 3, Order Number: 325384-092US, June 2026."
tags: [ linux-kvm, intel-sdm ]
draft: true
---

# Prerequisites

1. Basic C and x64 assembly knowledge.

2. A general understanding of the x86 architecture. The most straightforward way to obtain it is to read the "*Intel 64 and IA-32 Architectures Software Developer's Manual*". They are very HUGE, so obviously you don't have to read them completely. These chapters would be enough: <FILL IN>.

3. An understanding of the Linux VFS, device files, `ioctl` and anonymous inodes is required. If you don't have it, you can check out this [*text*](https://aggrawal-ankur.github.io/posts/kvm/dev-kvm/).

# Premise

Suppose I want to run another OS on the existing hardware next to the primary OS. It is not possible due to the environment mismatch. An OS kernel expects a ring 0 environment, while a Linux process normally runs in ring 3.

How about creating an environment where an OS kernel can execute as a normal process? Basically, we have to create a virtualized version of the machine environment that is possible given the available hardware resources. That's what a virtual machine is.

Historically, this was achieved with software emulation. However, it incurs huge performance overhead. That's why, virtualization support was baked in the processor itself. This significantly reduced the performance overhead. This allows us to run VMs with near-native performance.

A KVM-based virtual machine running on an Intel x86_64 processor is a machine environment created by the Linux kernel and a userspace virtual machine monitor (VMM) in software using the virtualization features present in an x86 processor.

---

While this environment is primarily designed to run operating systems as standard Linux processes, it is not limited to it.

This environment is configurable, so the sophistication level of a VM depends on the purpose it is created for. For example, running an OS kernel demands essentially the whole machine environment, while a toy demonstration executing a `hlt` instruction requires only a tiny set of features.

Therefore, a virtual machine could be defined as a configurable virtualized machine environment, which is made up of certain data structures, and their availability defines the sophistication of a VM.

We can create a VM that is enough to run a `hlt` instruction, which requires the bare minimum features, or a VM that is enough to run a full-fledged OS kernel. Both are valid virtual machines.

---

With hardware virtualization, the code that executes in a virtual machine is not emulated. It runs directly on the physical processor, without any intervention. That's how we get "near-native" performance.

To really understand what a virtual machine is, and everything downstream, we have to understand these "virtualization features" in an x86 processor, followed by how KVM uses them.

# The Hardware Features

There are several additions that were made to x86 class processors to support virtualization. Here we will discuss the ones that are relevant to us right now.

## VMX Operation

Normally a processor has 4 privilege levels, called rings. Ring 0 has the highest privilege, where the OS kernel runs, and ring 3 has the lowest privilege level, where userspace apps run.

The first addition that was made to support virtualization was adding a new mode of operation, called the "***VMX operation***".

"VMX operation" is not the default execution mode of an x86 processor. The `VMXON` instruction toggles a bit in the `CR4` register to enable it. However, there is no bit that determines whether the processor is in VMX root mode or VMX non-root mode, which is intentional so that the code running inside a VM can't figure it out.
> *Before executing the `VMXON` instruction, an aligned 4 KiB region, called the **VMXON region**, must be allocated and passed to the `VMXON` instruction as an argument.*
> 
> *It is one per physical CPU and the physical processor uses it internally to support the VMX operation mode.*
> 
> *It is not very much important to us, but remember it.*

The processor enters this mode only when the first VM is created, and leaves it when the last VM is torn down, using the `VMXOFF` instruction.
> VET IT, ESPECIALLY THE TORN DOWN CLAIM.

In this mode, the execution context is divided into "***VMX root mode***" and "***VMX non-root mode***", and the rings are duplicated for each.

The host runs in VMX root mode, consequently, the VMM runs in VMX root mode as well. The code inside the virtual machine runs in VMX non-root mode. This code is commonly called "***guest code***".
> *Note that the VMM runs in **ring 3** of the VMX root mode, as it is a userspace program.*
> 
> *Normally the guest starts execution in **ring 0**, just like a normal machine, and the sophistication of the guest code decides whether it ever establishes ring 3.*

``` {no-read-time}
VMX Root Mode                     VMX Non-Root Mode
   Ring 0 (Host Kernel)                Ring 0 (Guest Kernel)
   Ring 1                              Ring 1       
   Ring 2                              Ring 2       
   Ring 3 (Host Userspace)             Ring 3 (Guest Userspace)
```

## VM Transitions

The unprivileged instructions in the guest code execute directly on the physical processor. When a privileged instruction is encountered, the guest transitions into its ring 0, then into the host's ring 0. This is called a "***VM-exit***".
> *If the guest code is running in **ring 0** itself, it will transition into the **host's ring 0** directly.*

Certain VM exits are handled by KVM itself. The KVM driver resolves the issue and hands control back to the guest.

Other VM exits require VMM intervention, in which case, the control flows back to host's ring 3.
  - The VMM might have to initiate another ring 0 transition depending on the operation.
  - Once the issue is resolved, the control flows back to host's ring 0, which hands it over to the guest's ring 0 and the execution resumes.

When the control flows back to the guest, it is called a "***VM-entry***". There are two instruction that initiate a VM entry.
  1. `VMLAUNCH` is used when the VM is entered for the first time.
  2. `VMRESUME` is used when the VM is entered subsequently.

---

Therefore, transitions into the 
  - VMX non-root operation are called VM-entries.
  - VMX root operation are called VM-exits.

## Virtual Processor

A virtual machine has virtual processors (or vCPUs). A virtual processor is a data structure that organizes information that the physical processor needs to execute code in the VMX non-root mode.

Running a vCPU means using this information to run the actual physical processor in VMX non-root mode.

A physical processor has multiple cores (or threads), called logical processors. Each logical processor is independent in its functioning. It is not blocked while others are running.

Similarly, vCPUs are threads that are scheduled on these logical processors. Just like multiple threads can be scheduled on the same logical processor, so as multiple vCPUs.

However, note that a vCPU is not a thread itself. It is just "data". We have to create the threads ourselves, and those threads get scheduled on the logical processors. We will dive more into this later.

---

`struct kvm_vcpu` represents the generic data, while vendor-specific data is stored in `struct vcpu_vmx` (Intel) or `struct vcpu_svm` (AMD), with `struct kvm_vcpu` embedded in them.

  - `struct kvm_vcpu` is defined in [*include/linux/kvm_host.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kvm_host.h?h=v7.2.12#n324).
  - `struct vcpu_vmx` is defined in [*arch/x86/kvm/vmx/vmx.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.h?h=v7.2.12#n206).

## The VMCS Region

The VMX non-root operation and the VM transitions are facilitated by a data structure, called the "***virtual machine control structure (VMCS)***". It influences the behavior of the physical processor in the VMX non-root mode.

The VMCS region exists one per vCPU. At any instant, only one VMCS region (or vCPU) is active on a given logical processor, as only one thread could be scheduled on a logical processor at an instant.

Primarily, there are three data structures associated with VMCS.
  1. `struct vmcs` represents the hardware layout of the VMCS region. It is vendor-specific.
  2. `struct loaded_vmcs` represents the generic software layout of the VMCS region.
  3. To know all the VMCS that are currently associated with a particular logical processor, there is a per-logical-cpu doubly-linked list, called `loaded_vmcss_on_cpu`, defined in [*arch/x86/kvm/vmx/vmx.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n596).

A `struct vcpu_vmx` embeds a `struct kvm_vcpu` and `struct loaded_vmcs`. `loaded_vmcs` points to the `struct vmcs` associated with this vCPU.
> *`struct vcpu_vmx` also contains a `struct loaded_vmcs*`, which is relevant in nested virtualization. In our case, it points to the `struct loaded_vmcs` instance.*

---

The VMCS region spans a maximum of 4 KiB. However, the exact size is implementation-specific and can be determined using the `IA32_VMX_BASIC` MSR.

The first 8 bytes in the VMCS region store the *revision identifier* and *abort indicator*. The rest of the VMCS is used to control the VMX non-root operation and the VM transitions.

The VMCS data is logically divided into six groups.
  1. Guest-state area.
  2. Host-state area.
  3. VM-execution-control fields.
  4. VM-exit control fields.
  5. VM-entry control fields.
  6. VM-exit information fields.

> *The VM-execution control fields, the VM-exit control fields, and the VM-entry control fields are sometimes collectively referred to as VMX controls.*

---

For the sake of completeness, there are two types of VMCS: ***ordinary VMCS*** and ***shadow VMCS***. What we are studying is ordinary VMCS; shadow VMCS isn't relevant yet.

Most of the fields in the VMCS aren't relevant at this stage, so we will discuss them in brief only.

### Guest State Area

Processor state inside the VM is saved here upon a VM exit and restored on VM entry. It includes guest register state and non-register state.
> *The non-register state is irrelevant right now, so skipped.*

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

> *RAX, RBX, RCX, RDX, RSI, RDI, RBP, and R8-R15 are missing from the list.*
> 
> *These registers are stored within the vCPU. I am not sure why that's the case.*

### Host State Area

Processor state of the host is saved here upon a VM entry and restored on a VM exit.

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

> *Most of them are irrelevant at this stage, but remember processor-based vm-execution controls. We will use them soon.*

### VM-Exit Control Fields

The VM-exit control fields govern the behavior of VM exits.

### VM-Entry Control Fields

The VM-entry control fields govern the behavior of VM entries.

### VM-Exit Information Fields

The VMCS contains a section of fields that contain information about the most recent VM exit.

## Address Translation (EPT)

[TODO]

---

That covers the hardware features we need. Now it's time to step into KVM.

The workflow usually starts with opening the `/dev/kvm` device file, followed by issuing different `ioctl` calls.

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

Creating a virtualized machine environment that could execute a `hlt` instruction is quite simple.
  1. Make sure hardware virtualization is enabled.
  2. Open the `/dev/kvm` device file.
  3. Call `KVM_CREATE_VM` to create a VM.
  4. Call `KVM_CREATE_VCPU` to create a vCPU.
  5. Allocate memory for the VM and set up the guest code.
  6. Start the virtual machine.

If you have explored an elementary KVM example, like [kvm-hello-world](https://github.com/dpw/kvm-hello-world/tree/master), you are likely aware of these steps. We will dive into the same steps, but at a deeper level, and reveal the actual machinery they abstract.

We already understand steps 1 and 2, so we will start from step 3. But before that, remember two things.

Briefly, there are two kinds of data structures in KVM.

1. ***Internal Structures***, which are accessed through a file descriptor.
2. ***Shared Structures***, memory associated to which is directly accessible to both the VMM (userspace) and KVM (kernel space).

Because these functions are really big, we will explore only the parts that are relevant to us right now.

## KVM_CREATE_VM

A virtual machine is made up of different data structures. These data structures are held together by `struct kvm`. It is an internal structure, so access to it is managed through a file descriptor.

`struct kvm` is generic. The vendor-specific data is stored in `struct kvm_vmx` (for Intel) and `struct kvm_svm` (for AMD), with `struct kvm` embedded in them.

  - `struct kvm` is defined in [*include/linux/kvm.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kvm_host.h?h=v7.2.12#n769).
  - `struct kvm_vmx` is defined in [*arch/x86/kvm/vmx/vmx.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.h?h=v7.2.12#n296).

We use the file descriptor returned from opening the `/dev/kvm` device file to create a virtual machine.
```c
int dev_kvm_fd = open("/dev/kvm", O_RDWR | O_CLOEXEC);
if (dev_kvm_fd < 0){
  perror("open /dev/kvm");
  return 1;
}

int vm_fd = ioctl(dev_kvm_fd, KVM_CREATE_VM, 0);
if (vm_fd < 0){
  perror("KVM_CREATE_VM");
  return 1;
}
```

We can notice that we always check that the returned file descriptor is `<0`. File descriptors are unsigned integers and the POSIX API mandates to return the lowest free descriptor. 0 is the smallest value in the unsigned range.

Now open [*virt/kvm/kvm_main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12). This is where our journey starts.

  - Search `KVM_CREATE_VM` with the "matching case" filter. There is only occurrence, which is inside `kvm_dev_ioctl()`.

  - Search `kvm_dev_ioctl` with the "match whole word" filter. There are three occurrences, one for the function definition itself, and the two are in the `file_operations` table initialization.

    ```c
    static struct file_operations kvm_chardev_ops = {
    	.unlocked_ioctl = kvm_dev_ioctl,
    	.llseek         = noop_llseek,
    	KVM_COMPAT(kvm_dev_ioctl),
    };
    ```

This proves that the `ioctl(dev_kvm_fd, KVM_CREATE_VM, 0)` call resolves to `kvm_dev_ioctl()` via `kvm_chardev_ops->unlocked_ioctl`.

> *A useful tip while exploring `kvm_main.c`. The quickest way to find the entrypoint corresponding to an ioctl macro is to search `"case KVM_MACRO"` (no filters needed).*

Let's see what gets created in the name of a virtual machine.

### kvm_dev_ioctl_create_vm()

1. `get_unused_fd_flags()` is called to find the lowest unused file descriptor for the current process.
2. `kvm_create_vm()` creates a "virtual machine".
3. `anon_inode_getfile()` gets a file descriptor whose `private_data` is set to the initialized `struct kvm` object and the `file_operations` pointer is initialized to `kvm_vm_ops`.
4. Finally, `fd_install` is called to put this file descriptor into the current process's descriptor table.

Let's explore `kvm_create_vm()` now.

### kvm_create_vm()

`kvm_arch_alloc_vm()` is called to allocate a `struct kvm` object. It also reserves for the vendor-specific structure.
  - It is defined in [arch/x86/include/asm/kvm_host.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/include/asm/kvm_host.h?h=v7.2.12#n2091).
  - It uses `kvm_x86_ops.vm_size` to determine the total size to allocate, which is `sizeof(struct kvm_vmx)`. It is initialized in [*arch/x86/kvm/vmx/main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/main.c?h=v7.2.12#n892).

Rest of the function initializes `struct kvm`.

---

This is what creating a virtual machine is. Let's create a vCPU now.

## KVM_CREATE_VCPU

Search `"case KVM_CREATE_VCPU"` in `kvm_main.c`. It is a part of `kvm_vm_ioctl()`, which is registered with `kvm_vm_ops->unlocked_ioctl`.

### kvm_vm_ioctl_create_vcpu()

`kmem_cache_zalloc()` allocates space for `vcpu_vmx` and `kvm_vcpu`.

`alloc_page()` allocates space for the `struct kvm_run` object for this vCPU.
> *More on this later.*

`kvm_vcpu_init()` and `kvm_arch_vcpu_create()` initializes the vcpu.

`create_vcpu_fd()` is called to get a file descriptor for the vCPU using `anon_inode_getfd()`, whose `private_data` is set to `vcpu` and `file_operations` pointer is set to `kvm_vcpu_fops`.

The real complexity is hidden behind `kvm_arch_vcpu_create()`. Let's step into that.

### kvm_arch_vcpu_create()

**A friendly reminder:** *the nesting here is absolutely crazy; if it is exhausting, remember that you are not alone.*

The functions we are going to discuss here are defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n11979) and [*arch/x86/kvm/vmx/vmx.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n7670). The functions in `x86.c` are general to the x86 architecture, while `vmx.c` contains Intel specific functions.

`kvm_arch_vcpu_create()` is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n11979). It does a lot of things, but only three things are relevant to us at this stage.

```c
/* A static call that resolves to vmx_vcpu_create() in vmx.c. */
kvm_x86_call(vcpu_create)(vcpu);

/* Defined in x86.c */
kvm_vcpu_reset();
```

`vmx_vcpu_create()`
  - `alloc_loaded_vmcs()` calls `alloc_vmcs()`, which calls `alloc_vmcs_cpu()` to allocate the VMCS region for this vCPU, and a pointer to it is saved in the `vmcs01->vmcs`. Next it initializes the rest of the `struct loaded_vmcs` instance, i.e. `vmcs01`.
  - The `loaded_vmcs` pointer is initialized to `&vmx->vmcs01`.

`kvm_vcpu_reset()` sets the vCPU fields, as per the hardware x86 power-on reset state. A static call to `vmx_vcpu_reset()` is made, which calls `__vmx_vcpu_reset()`, which calls `init_vmcs()`, which initializes the VMCS for this vCPU using the `vmcs_config`.

---

That's what creating a vCPU is. It's crazy that we have explored only a tiny fraction of it, and even that fraction doesn't make sense completely.

Honestly, it is not supposed to make any sense. KVM is a code base which is about two decades old. We can't suppose to open it and understand it in first go. We have to understand the architecture incrementally and learn how KVM actually implements those things.

Therefore, it's an effortful and time-taking pursuit. Anyways, it's time to move on to the next step.

---

Let's move on to the next step.

## The Shared Communication Channel

Just like every program leaves a status after its execution, so does the guest code. KVM maintains this state, along with a bunch of other things, thanks to the complexity of the environment, in a structure called `kvm_run`, which is defined in [*include/linux/uapi/kvm.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/uapi/linux/kvm.h?h=v7.2.12#n223).

`struct kvm_run` is a shared, two-way communication channel between the VMM and KVM. KVM uses it to notify the VMM about something that needs attention, and the VMM uses it to communicate what the kernel should do.

It is different from other data structures because accessibility to the memory associated with this data structure is direct, instead of a file descriptor.

In the previous section, we have studied that the `kvm_run` object is one per-vCPU, and memory for it is reserved by `kvm_vm_ioctl_create_vcpu()`. This memory is mmap-ed by the VMM to get direct access to it.
> *Knowing this is enough. If we chose the explore further, we will find ourselves into the virtual memory subsystem.*

```c
int size = ioctl(dev_kvm_fd, KVM_GET_VCPU_MMAP_SIZE, 0);
if (size < 0){
  perror("KVM_GET_VCPU_MMAP_SIZE");
  return 1;
}

struct kvm_run* kvm_run = mmap(
  NULL, size,
  PROT_READ | PROT_WRITE,
  MAP_SHARED,
  vcpu_fd, 0
);
if (!kvm_run){
  perror("mmap KVM_GET_VCPU_MMAP_SIZE");
  return 1;
}
```

I am not sure if you have spot that, but `mmap` here looks a little weird, as every userspace handler normally takes a `fd` as the first argument. This confused me a little bit, only to realize that `kvm_vcpu_fops`, i.e. the `file_operations` table for vCPUs, defines an `mmap` handler, i.e. `kvm_vcpu_mmap`, which is what this `mmap` call resolves to.

---

The next step is setting up the guest registers.

## Guest Register Setup

The setup is divided into general-purpose and special registers.

As we have seen in the vCPU setup part, the kernel sets the guest registers as per the x86 power-on reset state. Therefore, we start by fetching what KVM has already set for this vCPU, and make our changes accordingly.

Generally, on the first run, we only fetch special registers, as general purpose registers are general, after all, so overwriting them with zeros doesn't affect the execution in any way. The only exception to this is `rflags`, as x86 demands the second bit to be `1`.

```c
struct kvm_regs regs;
memset(&regs, 0, sizeof(regs));
regs.rip = 0;
regs.rflags = 0x2;

if (ioctl(vcpu_fd, KVM_SET_REGS, &regs) < 0){
  perror("KVM_SET_REGS");
  return 1;
}


struct kvm_sregs sregs;
if (ioctl(vcpu_fd, KVM_GET_SREGS, &sregs) < 0){
  perror("KVM_GET_SREGS");
  return 1;
}
sregs.cs.base = 0;
sregs.cs.selector = 0;

if (ioctl(vcpu_fd, KVM_SET_SREGS, &sregs) < 0){
  perror("KVM_SET_SREGS");
  return 1;
}
```

> *In this setup, the guest code starts at 0, which is why `RIP` and `CS` segment are set to 0.*
>
> *Technically, we don't have to set `RIP` again, as everything is zeroed before, but we do that for clarity.*

---

The only thing that remains now is to reserve memory for the guest code.

## Guest Code Setup

We reserve a piece of memory in the host's userspace, place the guest code in it, and inform KVM about it.

`struct kvm_userspace_memory_region` organizes the metadata about a userspace memory region. It is defined in [*include/uapi/linux/kvm.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/uapi/linux/kvm.h?h=v7.2.12#n30).
> *There is an extended version of it, called `kvm_userspace_memory_region2`, but we don't need it yet.*

```c
#define  GUEST_MEM_SIZE  (1 << 20)  // 1MiB

static const
unsigned char guest_code[] = { 0xf4 };  /* 0xf4 is the HALT opcode. */

struct kvm_userspace_memory_region guest_code_region;

guest_mem = mmap(
  NULL,
  GUEST_MEM_SIZE,
  PROT_READ | PROT_WRITE,
  MAP_PRIVATE | MAP_ANONYMOUS,
  -1, 0
);

guest_code_region.slot = 0;
guest_code_region.memory_size = GUEST_MEM_SIZE;
guest_code_region.userspace_addr  = (uint64_t)(guest_mem);
guest_code_region.guest_phys_addr = 0;
guest_code_region.flags = 0;

if (ioctl(vm_fd, KVM_SET_USER_MEMORY_REGION, &guest_code_region) < 0){
  perror("KVM_SET_USER_MEMORY_REGION");
  return 1;
}

memcpy(guest_mem, guest_code, sizeof(guest_code));
```

All that is left now is running the guest code.

## KVM_RUN

So, what does it mean to "run" a vCPU? Let's see.

Search for `case KVM_RUN` in `kvm_main.c`. We will land straight into `kvm_vcpu_ioctl()`. The main thing here is `kvm_arch_vcpu_ioctl_run()`, which is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n11521). The `pid` stuff is not relevant right now.

`vcpu_load()` loads the VMCS corresponding to the vCPU on a logical processor.

`vcpu_run()` calls `kvm_vcpu_running()` to check if the vCPU is in "runnable state". If it is, it calls `vcpu_enter_guest()` to run the guest.

`vcpu_enter_guest()` is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n10672).
  - A static call to `vmx_prepare_switch_to_guest()` is made to save the non-VMCS host state and loads the guest state.
  - A static call to `vmx_vcpu_run()` is made to actually run the guest code.

`vmx_vcpu_run()`, just like any other function, does multiple things. The thing that interests us is `vmx_vcpu_enter_exit()`, which calls `__vmx_vcpu_run()`, which is defined in [*arch/x86/kvm/vmx/vmenter.S*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmenter.S?h=v7.2.12).

I don't recommend reading `vmenter.S` because it is unprocessed assembly; it is macro heavy and contains C stuff. I have removed all the unnecessary stuff and you can read a clean GAS version of it [here](https://github.com/aggrawal-ankur/litevm/blob/main/mod-vmenter.S).

[FILL IN]


---

```c
printf("Starting the VM....\n");
if (ioctl(vcpu_fd, KVM_RUN, 0) < 0){
  perror("KVM_RUN");
  return 1;
}
```

All we need now is to intercept the exit, which is what `kvm_run` is for.

```c
printf("VM Exited....\n");
printf("Exit Reason: %d\n", kvm_run->exit_reason);

switch (kvm_run->exit_reason){
  case KVM_EXIT_HLT:
    printf("GUEST CODE executed the HALT instruction.\n");
    break;

  default:
    fprintf(
      stderr, 
      "Expected error code %d, got %d\n", 
      KVM_EXIT_HLT, kvm_run->exit_reason
    );
}
```

Don't forget to close the file descriptors and release the mmap-ed memory.

```c
close(vcpu_fd);
close(vm_fd);
close(dev_kvm_fd);
munmap(kvm_run, size);
munmap(guest_mem, GUEST_MEM_SIZE);
```

The complete version could be accessed on [GitHub](https://github.com/aggrawal-ankur/litevm/blob/step-01a/litevm.c).

Running it is simple too. Makefile are too sophisticated at this stage. Any C compiler would do it. I prefer `gcc`.
```bash
$ gcc main.c -o main
$ ./main

Starting the VM....
VM Exited....
Expected Exit Reason 5 , Actual Exit Reason: 5
GUEST CODE executed the HALT instruction.
```

Here is the interesting part. What if a `hlt` doesn't trigger a VM exit?

Open page 27-11 in Intel SDM, Volume 3 and focus on table 27-6. It lists "Primary Processor-Based VM-Execution Controls". Here, bit 7 is for the `hlt` instruction.

Open `vmx.h` and look for `CPU_BASED_HLT_EXITING`.

`__KVM_REQUIRED_VMX_CPU_BASED_VM_EXEC_CONTROL` refers all the primary processor based VM-Execution Controls that KVM sets to trigger a VM exit in `setup_vmcs_config`.

We can overwrite this.
