---
title: "Understanding The KVM Selftests"
publishDate: "2026-12-28"
# updatedDate: "2026-M-D"
description: "An in-depth account of the kvm-selftests framework. It is written during the `v7.4.0-rc7` to `v7.` mainline releases."
tags: [ linux ]
draft: true
---

# Premise

The kernel selftests are userspace programs and scripts that test the running kernel's UAPI (syscalls, ioctls, etc) from userspace.

Selftests are one of the easiest starting points in the kernel, compared to stepping into a subsystem directly. I want to contribute into the KVM subsystem, and that's why I started with the KVM selftests.

They are located in the `root/tools/testing/selftests` directory.

---

As I was exploring them, I was expecting something like this: "all the selftests are organized in this directory, which contains sub-directories for each subsystem, which organizes the tests for that subsystem, where a test is as simple as a single C file."

However, it is not as simple as this. Each test involves lots of boilerplate, which the developers have organized at several levels, so that we don't have to write that again-and-again, and these layers are what used to create a test.

That's how tests that could be as simple as **self-contained C files** have evolved into a complex setup, which is normally called, the **Kselftest Framework**.

Obviously, this is my first time exploring a test suite, so it is natural for me to have very simple expectations. But it is the time to correct them.

---

The kselftest framework provides the core infrastructure for test creation, metadata management, and output formatting. But it is not enough, as different subsystems are structured differently so **what we are exactly testing** defines what we need beyond the core infrastructure.

These specific needs are provided by the subsystem itself, and they are organized as common files so that all the relevant tests in that subsystem can utilize them.
> *Does every test not utilize them? Yes. Some tests are simple enough that they don't require this boilerplate, so they are completely self-contained, as we have envisioned earlier.*
>
> *Once we have explored what this kselftest and subsystem-specific infrastructure is, we will look at real tests in the KVM subsystem as well.*

When I was exploring the selftests in the KVM subsystem, I was repeatedly finding myself in this territory. It felt like I am not reading a test; there is something that is invisible, while being equally important. They were the KVM-specific common files.

When I opened these common files, it didn't took much to realize that they depend on something else too, which is how I found my way to the kselftest framework.

Because I can't unsee things, unless I have established that they aren't relevant in this moment, I decided to understand them, before diving into the actual KVM selftests.

As I have already gone through some selftests, I know that the use of this "infrastructure" depends on the complexity of the test itself. So, not all of them use it. But when a test uses them, I would be scratching my head, thinking it is some black magic. That's a good enough reason to explore them, in my understanding.

---

Let's dive into the Kselftest Framework.

# The Kselftest Framework

This framework is implemented across multiple directories and files, the root of which is `tools/testing/selftests`.
```
tools/testing/selftests
├── gen_kselftest_tar.sh
├── kselftest_install.sh
├── kselftest_harness.h
├── kselftest.h
├── run_kselftest.sh
└── ....

├── kselftest/
├──── ksft.py
├──── ktap_helpers.sh
├──── runner.sh
└──── ....

├── kselftest_harness/
├──── harness-selftest.c
├──── harness-selftest.expected
├──── harness-selftest.sh
└──── ....
```

These files constitutes the general kselftest framework, where `kselftest.h` and `kselftest_harness.h` are the core files and the rest of them are utilities.

Below is a brief description of these files.

| File | Description |
| ---- | ----------- |
| `kselftest_install.sh` | By default, test binaries exist along side the source and other build files (.c and .o). This script installs the built binaries and the `run_kselftest.sh` script into a separate directory. |
| `gen_kselftest_tar.sh` | It is used to create a tarball of the `run_kselftest.sh` script and the test binaries. Used by CI software. Not relevant here. |
| `run_kselftest.sh`  | It runs all the test binaries relevant on the machine. It uses `runner.sh`. |
| `kselftest.h` | *More on this below.* |
| `kselftest_harness.h` | *More on this below.* |

Let's dive into `kselftest.h`

## kselftest.h

***Open kselftest.h and read this text alongside.***

Every test is organized into a category after its execution is completed. There are 6 categories in which the result of a test is organized.

| Result | Macro | Value |
| ------ | ----- | ----- |
| The test passed. | `KSFT_PASS`  | 0 |
| The test failed. | `KSFT_FAIL`  | 1 |
| A test that was expected to fail failed. | `KSFT_XFAIL` | 2 |
| A test that was expected to fail passed. | `KSFT_XPASS` | 3 |
| A test was skipped. | `KSFT_SKIP`  | 4 |
| An error occurred. | NA | NA |

When `run_kselftest.sh` is used to run all the tests, `struct ksft_count` tracks the results and organize them into a conclusive metric.
```c
struct ksft_count {
  unsigned int ksft_pass;
  unsigned int ksft_fail;
  unsigned int ksft_xfail;
  unsigned int ksft_xpass;
  unsigned int ksft_xskip;
  unsigned int ksft_error;
};
```
> *I am not sure why it is called `ksft_xskip` and not `ksft_skip`.*

`ksft_cnt` is the runtime variables, initialized on static storage.

`ksft_test_num()` returns the total tests.

`ksft_inc_{pass, fail, xfail, xpass, xskip, error}_cnt()` functions increment the corresponding fields in `ksft_count`.

`ksft_get_{pass, fail, xfail, xpass, xskip, error}_cnt()` functions retrieves the corresponding fields in `ksft_count`.

`ksft_print_header()` mentions a term called "TAP". It stands for ***Test Anything Protocol***. The Kselftest framework uses "TAP version 13", the specification for which is at [*testanything.org*](https://testanything.org/tap-version-13-specification.html). The kernel has extended it and calls it `KTAP, version 1`. It is defined [*here*](https://docs.kernel.org/dev-tools/ktap.html).

I recommend reading them. They are almost the same, so you can read only KTAP and you'd be good. Internalize the format, as that's what visible when we use:
> *Some things might not make sense, so don't force it. It's not a necessity.*

```bash
make -C tools/testing/selftests/kvm run_tests
```

I know it's early, but I recommend you to run this command in the root of the source tree. No qemu, not anything. Just run it and let it print some output, then `[CTRL+C]` it. That's the exact output discussed in the specification.

Now read the remaining header file. You will come across the functions that are responsible to generate this output. You don't have to understand them line-by-line, although they are very straightforward, except the ones that involves the var-arg functions, which are used by variadic functions. Don't worry about them.

---

Therefore, `kselftest.h` is about printing the details of a test binary execution in the TAP v13 (or KTAP v1) format.

If we scroll back to the top, the description recommends `kselftest_harness.h` instead, as that's where the actual test framework exists, which includes `kselftest.h` for organizing the status of a test after its execution. However, it is not mandatory, and we will see the why soon.

Let's dive into `kselftest_harness.h`.

## kselftest_harness.h

This header file implements the actual testing framework.

As mentioned already, it includes `kselftest.h`, and if we search for `ksft_`, we'd find a pretty decent number of occurrences, which further proves that it is used for organizing the status of a test after its execution.

Apart from `kselftest.h`, there are a bunch of other files as well, where `poll.h` and `sys/wait.h` are particularly interesting. As we will advance into the file, we will get to know about them.

`TH_*` stands for "test harness log".

By default, logging is enabled, but we can disable it by setting `TH_LOG_ENABLED` to 0.

`TH_LOG` is a variadic macro, used to write logs to `TH_LOG_STREAM`, i.e. `stderr`. If you understand variadics, good for you. If you don't understand them, don't worry, the sorcery is not related with them. It is basically:
```c
#define TH_LOG(fmt, ...)    (      \
  if (TH_LOG_ENABLED)              \
    __TH_LOG(fmt, ##__VA_ARGS__);  \
)
```

> *If you want to know why the header file uses the weird version, read this [GitHub Gist](https://gist.github.com/aggrawal-ankur/6a46bc0096bcdee7a4abad6c4c0576db).*

`TH_LOG` calls `__TH_LOG`, which does the actual job. `__FILE__` and `__LINE__` are resolved by the C preprocessor to the filename and the exact line where the macro was invoked, respectively.


---

# KVM Kselftests Setup

| File | Description |
| ---- | ----------- |
| `lib/` | It defines common operations and test utilities; further divided into arch-specific code and general code. |
| `include/` | Directory for header files; further divided into arch-specific directories and general headers. |
| `arm64`, `loongarch`, `riscv`, `s390` and `x86` | Arch directories containing arch-specific tests. |
| `./*.c` | General tests applicable to all the architectures. |
| `libvfio/` | Not relevant yet. |
| `config`, `Makefile` and `Makefile.kvm` | Related to building tests. |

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


---

# Scratch Space

Test binary (1 .c file → 1 executable): When run_tests runs the suite, each binary (e.g., sync_regs_test) is 1 top-level test (ok 105 selftests: kvm: sync_regs_test).

Subtests / test cases (inside that binary):
  - In kselftest_harness.h, each TEST(name) or TEST_F(fix, name) is 1 subtest (one struct __test_metadata in a linked list, forked and run as its own case).
  - In kselftest.h-only tests, the author manually calls ksft_test_result_pass(...) for each subtest (10 / 10 tests passed).

