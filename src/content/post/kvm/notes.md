---
title: "NOTES while exploring the kvm source code"
publishDate: "2026-12-10"
# updatedDate: "2026-M-D"
description: "Notes taken while exploring KVM source code v7.2.6."
tags: [ linux-kvm ]
draft: true
---

# Files, Structures and Functions

## General Entrypoints

`virt/kvm/kvm_main.c` defines the entrypoints for the ioctl calls made in the userspace.
> Improve.

| # | Function | Description | Associated Descriptor |
| - | -------- | ----------- | --------------------- |
| 1 | `kvm_dev_ioctl()` | It is about the properties of the host system and the KVM device itself that stay the same regardless of the VM or vCPUs. | `/dev/kvm` |
| | | The generic ops are handled by it, and the arch-specific cases are routed to `kvm_arch_dev_ioctl` in `arch/x86/kvm/x86.c`. |
| 2 | `kvm_vm_ioctl()` | It is about VM related operations. | VM file descriptor (`KVM_CREATE_VM`) |
| | | The generic ops are handled by it, and the arch-specific cases are routed to `kvm_arch_vm_ioctl` in `arch/x86/kvm/x86.c`. |
| 3 | `kvm_vcpu_ioctl()` | It is about vCPU related operations. | vCPU file descriptor (`KVM_CREATE_VCPU`) |
| | | The generic ops are handled by it, and the arch-specific cases are routed to `kvm_arch_vcpu_ioctl` in `arch/x86/kvm/x86.c`. |
| 4 | `kvm_device_ioctl()` | *Irrelevant for now.* |


## kvm.h

`arch/x86/include/uapi/asm/kvm.h`

| # | Structure | Description |
| - | --------- | ----------- |
| 1 | `struct kvm_regs` | General-purpose registers. |
| 2 | `struct kvm_sregs`<br>`struct kvm_sregs2` | Special registers. |


`include/uapi/linux/kvm.h`

| # | Structure | Description |
| - | --------- | ----------- |
| 1 | `struct kvm_run` | |
| 2 | `struct kvm_userspace_memory_region`<br>`struct kvm_userspace_memory_region2` | |

# kvm_host.h

`include/linux/kvm_host.h`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct kvm` | |
| 2 | `struct kvm_vcpu` | |
| 3 | `struct kvm_memory_slot` | |
| 4 | `struct kvm_memslots` | |

`arch/x86/include/asm/kvm_host.h`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct kvm_vcpu_arch` |
| 2 | `struct kvm_arch` |
| 3 | `struct kvm_x86_ops` |

## x86-specific State

`arch/x86/kvm/x86.c`

| # | Functions | Description |
| - | --------- | ----------- |
| 1 | `kvm_arch_init_vm()` |
| 2 | `kvm_arch_vcpu_create()` |
| 3 | `kvm_arch_vcpu_ioctl_run()` |
| 4 | `vcpu_run()` |

`arch/x86/kvm/vmx/vmx.c`

| # | Functions | Description |
| - | --------- | ----------- |
| 1 | `vmx_vm_init()` |
| 2 | `vmx_vcpu_create()` |
| 3 | `vmx_vcpu_run()` |

## vmx.h

`arch/x86/kvm/vmx/vmx.h`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct vcpu_vmx` |
| 2 | `struct kvm_vmx` |
| 3 | `struct loaded_vmcs` |

`arch/x86/include/asm/vmx.h`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct vmcs` |
| 2 | `enum vmcs_field` |


`arch/x86/kvm/vmx/vmcs.h`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct vmcs_host_state` |
| 2 | `struct loaded_vmcs` |

`arch/x86/virt/hw.c`

| # | Structures | Description |
| - | ---------- | ----------- |
| 1 | `struct x86_virt_ops` |


# Macros To Functions

What do these `KVM_*` macros resolve to?

## KVM_CREATE_VM

- kvm_dev_ioctl()

  - kvm_dev_ioctl_create_vm()
    :: struct kvm  = kvm_create_vm();
    :: struct file = anon_inode_getfile();

    - kvm_create_vm()
      - kvm_arch_alloc_vm() -> kvzalloc()

      - kvm_arch_init_vm()
        - kvm_arch_init_vm() "x86.c"
          - kvm_x86_call(vm_init)(kvm) -> vmx_vm_init() "vmx.c"

      - kvm_enable_virtualization() "definition not found"


## KVM_CREATE_VCPU

- kvm_vm_ioctl_create_vcpu()
  :: struct kvm_vcpu;
  :: kvm_vcpu.run (i.e. struct kvm_run) = page_address(alloc_page(....))

  - kvm_vcpu_init()
  - kvm_arch_vcpu_create()
    - kvm_x86_call(vcpu_create)(vcpu) -> vmx_vcpu_create() "vmx.c"
      :: struct vcpu_vmx
      - alloc_loaded_vmcs(&vmx->vmcs01)
      - vmx->loaded_vmcs = &vmx->vmcs01
      - normal vmcs inside loaded_vmcs
  - create_vcpu_fd()
    - anon_inode_getfd()
  - kvm_arch_vcpu_postcreate()
    - vcpu_load()

## KVM_RUN

