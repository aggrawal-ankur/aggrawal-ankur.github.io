We open the `/dev/kvm` file and start issuing `ioctl` calls. But there is something that happens before it. That's where we will start our journey.

# The initialization of The KVM Drivers

The story starts with the initialization of the kvm drivers in memory. On x86, we have a general `kvm.ko` driver and a vendor specific driver, i.e. `kvm_intel.ko` for Intel x86 processors and `kvm_amd.ko` for AMD x86 processors.

The `kvm.ko` driver contains the generic KVM and x86 code, while `kvm_intel.ko` and `kvm_amd.ko` modules contain Intel and AMD specific code, respectively.

The initialization of these drivers start with `vt_init()`, which is registered as the entrypoint in [*/arch/x86/kvm/vmx/main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/main.c?h=v7.2.12#n1088).

It calls `vmx_init()`, which is the entrypoint in the `kvm_intel.ko` module, and `kvm_init()`, which is the entrypoint in the `kvm.ko` module.
  - `vmx_init()` is defined in [*arch/x86/kvm/vmx/vmx.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n8813).
  - `kvm_init()` is defined in [*virt/kvm/kvm_main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12#n6503).

## vmx_init()

It starts by checking whether the CPU supports VMX. It calls `kvm_is_vmx_supported()`, which calls `__kvm_is_vmx_supported()`, which uses the `CPUID` instruction to determine this.

If the VMX capabilities are present, it calls `setup_vmcs_config()`, which uses machine-specific registers (MSRs) to determine certain attributes and initializes the global VMCS configuration, i.e. `vmcs_config`. It is a structure of bitmasks that is used to initialize a VMCS on-demand.
> *It is defined in [arch/x86/kvm/vmx/capabilities.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/capabilities.h?h=v7.2.12#n53).*

`kvm.ko` is generic code, unaware of x86 vendor-specific (Intel/AMD) code. So, `kvm_x86_vendor_init()`, which is defined in [*arch/x86/kvm/x86.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/x86.c?h=v7.2.12#n9623), is called to bridge this gap.

A virtual machine can have multiple vCPUs, and each vCPU has a VMCS structure. A vCPU is just a thread that is scheduled on a physical processor. To know all the vmcs that are currently associated with a particular physical CPU, there is a per-cpu data structure defined in [arch/x86/kvm/vmx/vmx.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/arch/x86/kvm/vmx/vmx.c?h=v7.2.12#n596), called `loaded_vmcss_on_cpu`. This list is initialized as the next thing.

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

Now we will dive into some questions.
