---
title: "Understanding The KVM Selftests"
publishDate: "2026-12-28"
# updatedDate: "2026-M-D"
description: "An in-depth account of the kvm-selftests framework."
tags: [ linux ]
draft: true
---

# Premise

The kernel selftests are userspace programs and scripts that test the running kernel's UAPI (syscalls, ioctls, etc) from userspace.

They are designed differently for each subsystem, and they are located in `tools/testing/selftests`.

This text is only about the selftests corresponding to the KVM subsystem, which are organized in `root/tools/testing/selftests/kvm`.

Selftests are one of the easiest starting points in the kernel, compared to stepping into the subsystem directly. That's why I have started here.

As I was exploring them, I noticed that these tests aren't ordinary enough to be tests. I mean, their source is not a self-contained C file. The common functionalities are organized into a library, and each selftest uses it.

This motivated me to understand the design of the KVM selftests as a whole, as I was repeatedly finding myself into functions that don't look ordinary enough, or code that operates in ways it was harder for me to reason about.

It might be an extra undertaking, but I think it would be helpful in the long run. The reasons I think so are as follows.
  1. These tests are literally about KVM only, so I am not studying unrelated topics.
  2. Each test is a tiny VMM in itself, testing one specific behavior, or a class of behaviors. This is helpful not just in understanding KVM, but also in my own hypervisor project, called `litevm`.
  3. I have been reading huge code bases for a few months at this point (malloc.c in glibc and the chardev registry in Linux kernel). Those were passive readings, meant to understand the code base, not to contribute. Selftests, on the other hand, are largely complete, but they aren't 100% complete, which is why improvements keep arriving. I hope KVM selftests are less complicated than KVM, but both of them operate on the same principle, where things are already in good shape, but not perfect. So getting into selftests is like a more manageable beginning in the KVM subsystem.
  4. Maybe I could find something to improve along the way?

While it is helpful in understanding KVM, whether it'd useful from the perspective of landing contributions is a separate thing, which could be tested only when I am done with it.
> *This is something I'd update once I have the data, be it positive or negative.*

---

Therefore, the goal of this text is to understand the design of the KVM selftests.
> *This text is written during the `v7.4.0-rc7` to `v7.` mainline releases.*

# Jump In

Our journey starts into `root/tools/testing/selftests/kvm`, which is organized as follows:
  1. A directory for common operations and test utilities (`lib/`), which is further divided into arch-specific code and general code.
  2. A directory for header files (`include`), which is further divided into arch-specific directories and general headers.
  3. Arch directories containing arch-specific tests (`arm64`, `loongarch`, `riscv`, `s390` and `x86`).
  4. General tests applicable to all the architectures.
  5. There is a directory named `libvfio`, which is not relevant yet, so skipped.
  6. `config`, `Makefile` and `Makefile.kvm` are related to building these tests.

The `root/tools/testing/selftests` directory includes the general selftests infrastructure, shared by all the subsystems.
  1. `kselftest_install.sh` installs the built binaries AND THE `run_kselftest.sh` script into a clean directory. By default, binaries exist along side the source and other build files (.c and .o).
  2. `gen_kselftest_tar.sh` is used by CI software to create a tarball of the built tests and the `run_kselftest.sh` script.
  3. `run_kselftest.sh` is a shell script that runs the built tests.
  4. `kselftest_deps.sh` are the dependencies of these test binaries.
  5. `kselftest.h` and `kselftest_harness.h`
  6. `kselftest_module.h`

***Note: This text only explores the x86 suite.***

---

The core of the KVM selftests framework is in the `include/` and `lib` directories.

# Running These tests

> just raw thoughts, nothing to worry about in this section.

Before running them, we have to build them. The command below instructs `make` to cd into the following directory and build all the selftests.
```bash
make -C tools/testing/selftests/kvm -j$(nproc)
```

It is possible that the command fails. While I was building them, the command failed due to an issue related to header files. I resolved it with:
```bash
make headers
```

Now run the command previous to this again. It should succeed.
> *If it continues to spit errors, troubleshoot them.*

---

Now that we have the tests built, it is the time to execute them. We can execute them individually, or all at once. For example:
```bash
$ ./tools/testing/selftests/kvm/kvm_create_max_vcpus

Random seed: 0x772938c2
KVM_CAP_MAX_VCPU_ID: 16384
KVM_CAP_MAX_VCPUS: 4096
Testing creating 4096 vCPUs, with IDs 0...4095.
Testing creating 4096 vCPUs, with IDs 12288...16383.
```

We can also use the `run_test` command in `make` to run all the tests relevant to our machine.
```bash
$ sudo make -C tools/testing/selftests/kvm run_tests
```

However, it is not the right way to do it. These tests are designed for the kernel in the repository, not the one running on our system right now. Therefore, some tests might fail, even when there is nothing wrong with the test.
> VET IT.

For example, x/y tests fail on my system when ran with `run_tests`, as I am currently using kernel `v6.12.57`, while the kernel in the repo is `v7.`.
```bash
# Running kernel's version
uname -a

# Kernel in the repo (run in the root of the repo)
make kernelversion
```

There are a number of ways to run these tests, or the kernel, in general, to test our changes. I have discussed them properly [here]().
