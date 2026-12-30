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

It is primarily implemented in `tools/testing/selftests/.`, but there are two more directories.
```bash
# The core implementation
tools/testing/selftests/
├── gen_kselftest_tar.sh
├── kselftest_install.sh
├── kselftest_harness.h
├── kselftest.h
├── run_kselftest.sh
└── ....

# KTAP (more on this later) helpers for non-C, shell-script selftests.
├── kselftest/
├──── ksft.py
├──── ktap_helpers.sh
├──── runner.sh
└──── ....

# Tests the Kselftest Framework itself.
├── kselftest_harness/
├──── harness-selftest.c
├──── harness-selftest.expected
└──── ....
```

The primary implementation is restricted in `kselftest.h` and `kselftest_harness.h`, while the rest of the files are utilities on top of them.

Below is a brief description of the relevant files.

| File | Description |
| ---- | ----------- |
| `kselftest_install.sh` | By default, test binaries exist along side the source and other build files (.c and .o). This script installs the built binaries and the `run_kselftest.sh` script into a separate directory. |
| `gen_kselftest_tar.sh` | It is used to create a tarball of the `run_kselftest.sh` script and the test binaries. Used by CI software. Not relevant here. |
| `run_kselftest.sh`  | It runs all the test binaries relevant on the machine. It uses `runner.sh`. |


Let's dive into `kselftest.h`.

***I recommend opening `kselftest.h` (and `kselftest_harness.h` later) and read this text alongside.***

## kselftest.h

A test is one executable binary that contains one or more sub-tests. The results of these sub-tests is categorized into one of the 6 categories.

| Result | Macro | Value |
| ------ | ----- | ----- |
| The test passed. | `KSFT_PASS`  | 0 |
| The test failed. | `KSFT_FAIL`  | 1 |
| A test that was expected to fail "failed". | `KSFT_XFAIL` | 2 |
| A test that was expected to fail "passed". | `KSFT_XPASS` | 3 |
| A test was skipped. | `KSFT_SKIP`  | 4 |
| An error occurred. | NA | NA |

This metric is managed using `struct ksft_count`.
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

When `run_kselftest.sh` is used to run multiple tests at once, the shell script tracks the test results as a whole. If any sub-test in the whole test suite fails, the test is counted as a failure.

`ksft_cnt` is the runtime variable, initialized on static storage. The following utilities are used to operate on this structure.
  1. `ksft_test_num()` returns the total tests.
  2. `ksft_inc_{...}_cnt()` functions increment the corresponding field.
  3. `ksft_get_{...}_cnt()` functions retrieves the current state of the a particular field.

The actual test framework `kselftest.h` is based on is called the [**Test Anything Protocol (or TAP)**](https://testanything.org/tap-version-13-specification.html). The kernel uses a modified version of the "TAP version 13" specification, called [**Kernel TAP v1 (KTAP v1)**](https://docs.kernel.org/dev-tools/ktap.html). `ksft_print_header()` prints the "TAP" specification used here.

I recommend reading them. They are short-and-simple. Also, they are mostly the same, so you can read only KTAP and you'd be good.
> *Some things might not make sense, so don't force them.*

Run this command in the root of the repository and press `[CTRL+C]` after a minute.
```bash
make -C tools/testing/selftests/kvm run_tests
```
> *We don't have to understand the output.*

We can notice that the output is similar to what discussed in the specification.

Now read the remaining header file. These functions and macros are what that are responsible to generate this output.

---

Therefore, `kselftest.h` organizes the results of a test binary execution in the KTAP v1 format.

Now scroll back to the top. The comment recommends to use `kselftest_harness.h` instead. Why? Let's dive into `kselftest_harness.h` and find it out?

## kselftest_harness.h

As we have seen, `kselftest.h` is only about managing the results of a test. It doesn't define what a test is, as this is what `kselftest_harness.h` is about. It implements the actual testing framework.

Looking at the `#includes`, we can notice `kselftest.h`, which is obvious. But there is `poll.h` and `sys/wait.h`, which is quite interesting. As we will explore this file, we will get to know their purpose.

Before we step into `kselftest_harness.h`, I have two notes for you.
  1. It is macro heavy and uses stringification (`#`) and token pasting (`##`) operators extensively. Staring at them for too long is not found to be helpful in my observation. So take rest when you start to feel hazy.
  2. Macros is probably the only way to do the kind of thing we are doing here (we will discuss it shortly). If you already have experience with this kind of sorcery, you are in great position. However, if it is your first time (like me), some imagination is **must** to understand these macros. I can only steer you in the intended direction, but in the end, you have to make sense of it yourself.

  > *It sounds scary, but it isn't.*

Let's start with a question. Focus properly as it reveals the entire design of the kselftest framework.

### So, what are we trying to do?

Every programming class teaches functions as named blocks of code that can be reused by calling them with their name. A function is good to condense code which is used often.

Functions are generally "called", which is why there is only one instance of the code they contain, despite 10s and 100s of calls made to the code. We jump on to the location where this code resides, execute it, and come back to the location it was called at.

But what if we need a way to create named blocks of code such that calling them copy-pastes the code the "name" refers to, at the location where the "name" was used? That's what macros, specifically `#define`, are for, right?

Function inlining also pastes the code at the call site, however, it is only a hint to the compiler. The compiler may refuse it. Moreover, inlining a function requires gluing it with the code at the call site. The code may undergo changes to fit in the call site, so it is non-deterministic.

There is one more issue with function inlining that makes it unsuitable for this endeavour. I can't access the definitions inside the function at the call site after the function is called. Declarations inside a function are local to it, and inlining preserves that.

Macro expansion, on the other hand, is 100% copy-pasting done by the preprocessor. It is always deterministic and allows the code that comes after it on the call site to use it. Take this, for example.
```c
#include <stdio.h>

#define SOME_MACRO()  int a = 5;

int main(void){
  SOME_MACRO()
  printf("a in SOME_MACRO() is %d\n", a);
}
```

It runs without any warnings or errors.
```bash
$ gcc main.c -o main
$ ./main

a in SOME_MACRO() is 5
```

Macros is the only way to achieve this in C, which is why `kselftest_harness.h` is macros heavy.

---

A sub-test normally contains two types of code. First is boilerplate, i.e. code that is common to all the sub-tests, and the second is code that is specific to that sub-test only.

We need a way to write sub-tests such that we primarily write the code specific to that sub-test only, while the boilerplate appears magically.

So, that's what we need to do, and we use macros to do it. Let's see how.

### The Terminology


---

By default, logging is enabled, but we can disable it by setting `TH_LOG_ENABLED` to 0.

`TH_LOG` is a variadic macro, used to write logs to `TH_LOG_STREAM`, i.e. `stderr`. If you understand variadics, good for you. If you don't understand them, don't worry, the sorcery is not related with them. It is basically:
```c
#define TH_LOG(fmt, ...)    {      \
  if (TH_LOG_ENABLED)              \
    __TH_LOG(fmt, ##__VA_ARGS__);  \
}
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

A subtest created with TEST() has no fixture. A subtest created with TEST_F() is attached to a fixture.
