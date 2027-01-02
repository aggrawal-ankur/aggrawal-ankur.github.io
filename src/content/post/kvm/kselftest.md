---
title: "Understanding The KSelftest Framework In The Linux Kernel"
publishDate: "2026-12-28"
# updatedDate: "2026-M-D"
description: "An in-depth account of the Kernel selftests framework."
tags: [ linux my-first-contribution ]
draft: true
---

# Notes For The Reader <!-- {collapsed} {no-read-time} -->

1. Everything discussed here is based on the `v7.4-rc7` release.
2. The data structures and other code snippets are formatted to my liking, which includes an indent of 2 whitespaces, the asterisk is attached to the data type (instead of the variable name), and lengthy function headers/calls are broken into multiple lines for readability.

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

# Introduction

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

The core implementation is present in `kselftest.h` and `kselftest_harness.h`, while the rest of the files are utilities on top of them.

Below is a brief description of the relevant files.

| File | Description |
| ---- | ----------- |
| `kselftest_install.sh` | By default, test binaries exist along side the source and other build files (.c and .o). This script installs the built binaries and the `run_kselftest.sh` script into a separate directory. |
| `gen_kselftest_tar.sh` | It is used to create a tarball of the `run_kselftest.sh` script and the test binaries. Used by CI software. Not relevant here. |
| `run_kselftest.sh`  | It runs all the test binaries relevant applicable on the machine. It uses `runner.sh`. |


Before we dive into these header files, let's understand some terminology.

## Test and Related Terms

A test is one executable binary that contains one or more **sub-tests**, the actual code that tests something.

There are many such "test binaries", and when we run them together through a runner script, the collection is called a **test suite**.
> *The test suite is dynamic. It may consist all the tests present in the kernel, tests particular to a subsystem, or the tests available to a particular architecture, etc.*

But we can run a test binary individually as well, in which case, the definition of tests and sub-tests might feel a bit awkward. The test binary being the "test suite" and the sub-tests being the "tests" feels significantly better here.

---

However, we will use the first set of definitions here.
  - **Test Suite** refers to all the tests ran by a runner script corresponding to a particular configuration.
  - **Test** refers to a single executable that is ran either by a runner script, or manually.
  - **Sub Test** refers to an actual piece of code that tests a particular functionality.

---

Let's dive into `kselftest.h`. I recommend you to open the header file and read it yourself. When you come across something unfamiliar, come back and read this text.

# KTAP Implementation (kselftest.h)

When a test binary is ran, the result of all the sub-tests is categorized into one of the 6 categories.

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

When `run_kselftest.sh` is used to run multiple tests at once, the shell script tracks the test results as a whole. If a sub-test in a test fails, the test is counted as a failure.

`ksft_cnt` is the runtime variable, initialized on static storage. The following utilities are used to operate on this structure.
  1. `ksft_test_num()` returns the total tests.
  2. `ksft_inc_{...}_cnt()` functions increment the corresponding field.
  3. `ksft_get_{...}_cnt()` functions retrieves the current state of the a particular field.

The actual test framework `kselftest.h` is based on the [**Test Anything Protocol (or TAP)**](https://testanything.org/tap-version-13-specification.html). The kernel uses a modified version of the "TAP version 13" specification, called [**Kernel TAP v1 (KTAP v1)**](https://docs.kernel.org/dev-tools/ktap.html).
> *`ksft_print_header()` prints the "TAP" specification used here.*

I recommend reading these documents. They are short-and-simple. Also, they are mostly the same, so you can read only KTAP and you'd be good.
> *Some things might not make sense, so don't force them.*

---

Run this command in the root of the repository and press `[CTRL+C]` after a minute.
```bash
make -C tools/testing/selftests/kvm run_tests
```

We don't have to understand the output to notice that the output is similar to what discussed in the specification. The remaining header file implements these functions and macros responsible to generate this output.

---

Therefore, `kselftest.h` reports the results of a test binary execution in the KTAP v1 format.

Now scroll back to the top. The comment recommends to use `kselftest_harness.h` instead. Why? Let's dive into `kselftest_harness.h` and find it out!

# The Test Infrastructure (kselftest_harness.h)

As we have seen, `kselftest.h` is only about reporting the results of a test. It doesn't define what a test is, as this is what `kselftest_harness.h` is about. It implements the actual testing framework.

Looking at the `#includes`, we can notice `kselftest.h`, which is obvious. But there is `poll.h` and `sys/wait.h`, which is a little bit unusual. As we will explore, we will get to know their purpose.

Before we step into `kselftest_harness.h`, I have two notes for you.
  1. It is macro heavy and uses stringification (`#`) and token pasting (`##`) operators extensively. Staring at them for too long is not found to be helpful in my observation. So take rest when you start to feel hazy.

     > *Don't worry if you don't understand these operators. We will explore them later.*

  2. Macros is probably the only way to do the kind of thing we are doing here (we will discuss it shortly). If you already have experience with this kind of sorcery, you are in great position. However, if it is your first time (like me), some imagination is **must** to understand these macros. I can only steer you in the intended direction, but in the end, you have to make sense of it yourself.

     > *It sounds scary, but it isn't.*

## The Design of a Test

We need a way to write sub-tests such that we primarily write the code specific to that sub-test, while the boilerplate appears magically. Also, the declarations in the boilerplate code must be available to the sub-test-specific code as well.

The only way to achieve this sorcery in C is by using macros. Let's understand why.

### Why Functions (and Inlining) is not Enough!

Every programming class teaches functions as named blocks of code that can be reused by calling them with their name. A function is good to condense code which is used often.

Functions are generally "called", which is why there is only one instance of the code they contain, despite 10s and 100s of calls made to them. We jump to the location where the associated code resides, execute it, and come back to the location it was called at.

But what if we need a way to create named blocks of code such that calling them copy-pastes the code the "name" refers to, at the location where the "name" was used? That's what macros, specifically `#define`, are for.

Function inlining also pastes the code at the call site, however, it is only a hint to the compiler. The compiler may refuse it. Even if the compiler did inlined the function, it is still unfavorable.
  1. Inlining a function requires gluing it with the code at the call site. The code may undergo changes to fit in the call site, so it is non-deterministic.
  2. Declarations inside a function are local to it, and inlining preserves that. We can't access the definitions inside the function at the call site after it is inlined (pasted) there.

### Why Macros is the Way!

Macro expansion is 100% copy-pasting. It is always deterministic and declarations inside the macro are accessible to the code that comes after it at the call site. Take this example.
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

## Methods of Creating a Sub-test

The Kselftest framework provides two ways to create a sub-test. Depending upon the scope and complexity of "what we are intending to test", we choose one of them. In either case, KTAP remains the reporting format. They are:

  1. Standalone sub-tests.
  2. Fixture-based sub-tests.

As we will explore them, we will notice that they involve boilerplate which is applicable only to a particular class of sub-tests. Other sub-tests might be simple enough to not require them.

Therefore, there is a third category of sub-test creation, where we don't use either of these methods. In this category, the entire sub-test code is written by the programmer, including any boilerplate. They are exactly what we have thought a test would look like, before starting this.
> *While they don't use `kselftest_harness.h`, they still use KTAP as the reporting format.*

---

So, we have three ways to create a sub-test.
  1. Plain sub-test, no use of `kselftest_harness.h`, only KTAP reporting.
  2. Sub-tests using `kselftest_harness.h`.
     1. Standalone sub-tests.
     2. Fixture-based sub-tests.

We are already aware of plain sub-tests, so we will explore sub-tests created using `kselftest_harness.h`.

## Running A Sub-Test

Running plain sub-tests is simply about executing the test binary that calls the sub-test functions one-by-one. While the same sequence is applicable to `kselftest_harness.h` based sub-tests as well, it has one extra step.

Sub-tests created using `kselftest_harness.h` are executed within a child process spawned by the test binary. More specifically, the test binary is forked once in case of standalone sub-tests, while twice for fixture-based sub-tests.

Let's understand why!

---

A test could be about virtually anything. Therefore, the meaning of "expected behavior" depends on "what we are testing". Take the following scenario.

The execution of a certain thing in the default environment should work normally, but in a certain different environment, it must segfault. So, in that environment, "segfault" is the expected behavior.

A segfault normally terminates the process. If the sub-test was executed in the same process, the segfault would bring everything to zero. However, running the sub-test in a separate process would keep the crash away from the parent process, i.e., the test binary, and the parent process can easily determine the exit reason.

What if a sub-test should never segfault, but somehow it did? Again, running it in a separate process would keep the crash contained to it.

A sub-test might be sophisticated enough to require testing across different configurations. Take memory constraints, for example.
  - We want to test how the thing behaves in ample memory versus constrained memory.
  - We can not cap how much memory a function can have, but creating a separate process to run that function only and putting the constraints on the process instead, can do it.

Therefore, it is clear that running sub-tests in a separate process has several advantages that could be beneficial to us.

---

We can notice that it is basically "process-level isolation" used cleverly to achieve our objectives. But it is beneficial to plain sub-tests as well! Absolutely.

As we will explore, we will realize that plain sub-tests plus process-level isolation is what standalone tests in `kselftest_harness.h` basically are. Then why do we have plain sub-tests at all? What's the point of their existence?

I can not give an authoritative answer, obviously. But we can understand the three offerings as three levels.
  1. The first level is very simple and deliberately trades complex setup costs. This is suitable for simple testing.
  2. The second level adds a little bit to the setup to allow more sophisticated tests to be implemented and ran with little effort.
  3. The third level adds more sophistication on top of the second level, allowing more complex tests to be implemented and ran with little effort.

With each level, the setup complexity increases, so as the features. Choosing which level is suitable for "what we are intending to test" remains our decision.

## Fixture-Based Setup

A ***fixture*** is an environment that a sub-test is created with, if the programmer opts for a fixture-based sub-test. First we define the environment (fixture), then we create one or more sub-tests using it.

Optionally, we can define one or more sets of parameters, called ***fixture variants***. Each variant can be used to create one or more configuration sets. Each sub-test is ran once for each configuration set.

Fixture-based setup is the most complicated sub-test setup here. It provides a huge boilerplate to the sub-tests. Understanding where the boilerplate ends and where the actual sub-tests specific logic and data structures start is the biggest challenge here.

Moreover, standalone sub-tests use the same infrastructure as fixture-based sub-tests. This further complicates understanding it, as the two things constantly collide.
> *Don't worry about this problem.*

---

Let's see how this stuff is implemented.

## The Test Metadata Structure

`struct __test_metadata` maintains the metadata about a sub-test.

```c
struct __test_metadata {
  const char* name;

  void (*fn)(
    struct __test_metadata*,
    struct __fixture_variant_metadata*
  );

  pid_t  pid;
  struct __fixture_metadata* fixture;

  void (*teardown_fn)(
    bool in_parent,
    struct __test_metadata* _metadata,
    void* self,
    const void* variant
  );

  int termsig;
  int exit_code;

  int trigger;
  int timeout;

  bool  aborted;
  bool* no_teardown;

  void* self;
  const void* variant;

  struct __test_results  *results;
  struct __test_metadata *prev, *next;
};
```

Below is a description of each field.

| Field  | Description |
| -----  | ----------- |
| `name` | The name of the sub-test. Used in logs and KTAP reporting. |
| `fn`   | Wrapper function that invokes the actual entrypoint function for the sub-test. |
| `pid`  | PID of the child process running the sub-test. |
| `fixture` | Pointer to the metadata structure of fixture the sub-test is created with. |
| `variant` | Pointer to the active configuration set (instance of a fixture variant struct). |
| `termsig`   | Expected termination signal. `-1` for normal exit (0). |
| `exit_code` | Result status (`KSFT_PASS`, `KSFT_FAIL`, etc.). |
| `timeout`   | How much time the sub-test should be given for execution (default is 30s). |
| `results`   | A shared buffer for the child process to communicate the result back to the parent process (test binary). |
| `teardown_fn` | The cleanup function that should run after the sub-test. *Applicable to fixture-based sub-tests only.* |
| `no_teardown` | It determines whether the cleanup function should be executed at all, even if everything is right. *Applicable to fixture-based sub-tests only.* |
| | `true` means the `teardown_fn` must not be executed; `false` implies we can execute it. *More on this later.* |
| `prev`, `next` | A doubly-linked list of all the sub-tests defined in this test binary. |
| `trigger` | *More on this later.* |
| `aborted` | *More on this later.* |
| `self`    | *More on this later.* |


## The Fixture Metadata Structure

The information associated with a fixture is stored in `struct __fixture_metadata`.
```c
struct __fixture_metadata {
  const char* name;
  struct __test_metadata* tests;

  struct __fixture_variant_metadata* variant;
  struct __fixture_metadata *prev, *next;
} _fixture_global __attribute__((unused)) = {
  .name = "global",
  .prev = &_fixture_global,
};
```

Below is a description of each field.

| Field   | Description |
| -----   | ----------- |
| `name`  | Name of the fixture. |
| `tests` | Head of the linked list of all the sub-tests created with this fixture. |
| `variant` | The head of the linked list of all variants associated with this fixture. |
| `prev`, `next` | A doubly linked list of all the fixtures defined in this test binary. |

All sub-tests in a test are part of a fixture. The sub-tests not implemented with the fixture machinery are part of the default fixture, called `_fixture_global`.

The `next` pointer is left `NULL` so that when the list is traversed, the loop can naturally stop if no fixture is defined.

`_fixture_global` is the first step in "*how standalone sub-tests fit in this fixture machinery*".

## The Fixture Variant Structure

The metadata associated with a fixture variant is stored in `struct __fixture_variant_metadata`.
```c
struct __fixture_variant_metadata {
  const char* name;
  const void* data;

  struct __test_xfail* xfails;
  struct __fixture_variant_metadata *prev, *next;
};
```

Below is a description of each field.

| Field  | Description |
| -----  | ----------- |
| `name` | Name of the variant. |
| `data` | The input parameters. |
| `prev`, `next` | A doubly linked list of all the variants defined in the test. |
| `xfails` | *More on this later.* |

## The Linked Lists

Every fixture defined in a test is a part of a linked list. This linked list is maintained by the `next/prev` pointers in `struct __fixture_metadata`.

`__fixture_list` points to the head of the linked list of fixtures defined in this test binary. It is initialized to `_fixture_global`.

```c
static struct __fixture_metadata*  __fixture_list = &_fixture_global;
```

When a test binary is ran, this linked list is traversed to obtain a fixture.
  - Each fixture has the `tests` pointer pointing to the head of the linked list of all the sub-tests created with it, and the `variant` pointer pointing to all the variants defined in this fixture.
  - One-by-one a sub-test and a configuration set is obtained and ran.

> *We'll go through the process in detail later.*

---

Before we explore sub-test creation, I recommend you to read this [GitHub Gist](https://gist.github.com/aggrawal-ankur/78b8857f68cc723a57dfc572059db2db) to understand the stringification (`#`) and token-pasting (`##`) operators, if you don't already.

Let's explore what a standalone (no fixture) sub-test looks like.

## Creating a Standalone Sub-test

We can use either `TEST()` or `TEST_SIGNAL()` macros to create a standalone sub-test. Both of them call `__TEST_IMPL()` under the hood.

As every sub-test is executed in a child process, the programmer can choose the termination signal they expect the sub-test to exit with. But it is optional.

`TEST()` is used when the sub-test is supposed to exit normally, i.e. 0. Otherwise, we use `TEST_SIGNAL()` to pass the expected termination signal.
> *Internally, -1 is passed as the termination signal in `TEST()`, which means normal exit (0).*

```c
#define TEST(test_name)                   __TEST_IMPL(test_name, -1)
#define TEST_SIGNAL(test_name, signal)    __TEST_IMPL(test_name, signal)
```

Have a look at the definition of `__TEST_IMPL`.
```c {collapsed} {no-read-time}
#define __TEST_IMPL(test_name, _signal) \
	static void test_name(struct __test_metadata *_metadata); \
	static void wrapper_##test_name( \
		struct __test_metadata *_metadata, \
		struct __fixture_variant_metadata __attribute__((unused)) *variant) \
	{ \
		test_name(_metadata); \
	} \
	static struct __test_metadata _##test_name##_object = \
		{ .name = #test_name, \
		  .fn = &wrapper_##test_name, \
		  .fixture = &_fixture_global, \
		  .termsig = _signal, \
		  .timeout = TEST_TIMEOUT_DEFAULT, }; \
	static void __attribute__((constructor(KSELFTEST_PRIO_TEST))) _register_##test_name(void) \
	{ \
		__register_test(&_##test_name##_object); \
	} \
	static void test_name( \
		struct __test_metadata __attribute__((unused)) *_metadata)
```

Honestly, it looks terrifying. But, after preprocessing, it would look like this:
```c
#define __TEST_IMPL(test_name, _signal)                                    \
                                                                           \
  static void my_test(struct __test_metadata*  _metadata);                 \
                                                                           \
  static void wrapper_my_test(                                             \
    struct __test_metadata*  _metadata,                                    \
    struct __fixture_variant_metadata __attribute__((unused))*  variant    \
  ){                                                                       \
    my_test(_metadata);                                                    \
  }                                                                        \
                                                                           \
static struct __test_metadata _my_test_object = {                          \
  .name    = "my_test",                                                    \
  .fn      = &wrapper_my_test,                                             \
  .fixture = &_fixture_global,                                             \
  .termsig = _signal,                                                      \
  .timeout = TEST_TIMEOUT_DEFAULT,                                         \
};                                                                         \
                                                                           \
static void                                                                \
__attribute__((constructor(KSELFTEST_PRIO_TEST)))                          \
_register_my_test(void)                                                    \
{                                                                          \
  __register_test(&_my_test_object);                                       \
}                                                                          \
                                                                           \
static void my_test(                                                       \
  struct __test_metadata __attribute__((unused)) *_metadata                \
)                                                                          \
```

This is substantially clean and inviting enough to look at. Let's read it.

---

We start with a forward declaration of a function whose name is passed as an input to the macro. This is the actual function for the sub-test.

Next we define a wrapper function that calls the test function declared above. It expects two arguments, which are the sub-test and fixture variant metadata.
> *While it doesn't do much here, it is absolutely merciless in fixture-based sub-tests.*

Then we define a `__test_metadata` object for this sub-test on static storage. Because it is a standalone sub-test, the fixture is `_fixture_global`.

Next we define another wrapper function. This one is crucial.
  - `constructor` is a compiler builtin that is used to put a function in the `.init_array` of the ELF metadata.
  - If you don't understand ELF, it's OK. In simple words, the `.init_array` section holds pointers to functions that must be called before the control is transferred to `main()`.
  - Executing this wrapper calls `__register_test()` that puts the `__test_metadata` object for this sub-test in the sub-tests linked list of the `_fixture_global` fixture, using the `LIST_APPEND` macro.
  - Because every sub-test is registered before `main()` is executed, `main()` can focus completely on running the sub-tests.

Last, we define the same function header as on the first line. But there is no semi-colon, as the body is provided by the programmer while creating the sub-test.
  - This body would contain all the sub-test instructions, which may include the helpers implemented by `kselftest_harness.h`, like `ASSERT_EQ`.
  - These macros rely on `__test_metadata` and `__fixture_metadata`, which is why the wrapper function exist. It's a way we provide these macros the access to these structures.

---

That's the boilerplate that a standalone test might require, that is automated using the `__TEST_IMPL` macro. It's simple, and clever, right? Make sure you understand it as it is the exact same pattern used by fixtures.

Before we look at a fixture-based test, we have to understand the macros that implement the lifecycle of a fixture.

## Fixture Lifecycle

The following macros implement a fixture-based sub-test.

| Macro | Purpose | Expectation |
| ----- | ------- | ----------- |
| `FIXTURE` | Creates a fixture. | A curly-braces block for the programmer-specific declarations in the fixture data structure. |
| `FIXTURE_VARIANT` | Creates a fixture variant structure. | A curly-braces block as the layout of this structure. |
| `FIXTURE_DATA` | Creates a fixture data structure. | NA |
| `FIXTURE_SETUP` | Defines the header for the function that setups up a fixture. | A curly-braces block as the function body. |
| `FIXTURE_TEARDOWN`</br>`FIXTURE_TEARDOWN_PARENT` | Defines the header for the function that cleans up a fixture, i.e. the function a pointer to which is stored in `_metadata->teardown_fn`. | A curly-braces block as the function body. *More on this below.* |
| `FIXTURE_VARIANT_ADD` | Creates a new config set for a particular fixture variant. | A curly-braces block as the config. |

> *Not sure about these definitions.*

Let's check them out.
> *Warning: Terrifying looking stuff ahead.*

```c {collapsed} {no-read-time}
#define FIXTURE_VARIANT(fixture_name) struct _fixture_variant_##fixture_name

#define FIXTURE_DATA(datatype_name) struct _test_data_##datatype_name

#define FIXTURE(fixture_name)                                          \
  FIXTURE_VARIANT(fixture_name);                                       \
  static struct __fixture_metadata _##fixture_name##_fixture_object =  \
    { .name =  #fixture_name, };                                       \
  static void                                                          \
  __attribute__((constructor(KSELFTEST_PRIO_TEST)))                    \
  _register_##fixture_name##_data(void)                                \
  {                                                                    \
    __register_fixture(&_##fixture_name##_fixture_object);             \
  }                                                                    \
  FIXTURE_DATA(fixture_name)

#define FIXTURE_SETUP(fixture_name)                             \
  static void fixture_name##_setup(                             \
    struct __test_metadata __attribute__((unused)) *_metadata,  \
    FIXTURE_DATA(fixture_name) __attribute__((unused)) *self,   \
    const FIXTURE_VARIANT(fixture_name)                         \
      __attribute__((unused)) *variant                          \
  )

#define FIXTURE_TEARDOWN(fixture_name)                 \
  static const bool fixture_name##_teardown_parent;    \
  __FIXTURE_TEARDOWN(fixture_name)

#define FIXTURE_TEARDOWN_PARENT(fixture_name)                 \
  static const bool fixture_name##_teardown_parent = true;    \
  __FIXTURE_TEARDOWN(fixture_name)

#define __FIXTURE_TEARDOWN(fixture_name)                        \
  static void fixture_name##_teardown(                          \
    struct __test_metadata __attribute__((unused)) *_metadata,  \
    FIXTURE_DATA(fixture_name) __attribute__((unused)) *self,   \
    const FIXTURE_VARIANT(fixture_name)                         \
      __attribute__((unused)) *variant                          \
  )

#define FIXTURE_VARIANT_ADD(fixture_name, variant_name)            \
  extern const FIXTURE_VARIANT(fixture_name)                       \
    _##fixture_name##_##variant_name##_variant;                    \
  static struct __fixture_variant_metadata                         \
    _##fixture_name##_##variant_name##_object =                    \
    { .name = #variant_name,                                       \
      .data = &_##fixture_name##_##variant_name##_variant};        \
  static void __attribute__((constructor(KSELFTEST_PRIO_TEST)))    \
    _register_##fixture_name##_##variant_name(void)                \
  {                                                                \
    __register_fixture_variant(&_##fixture_name##_fixture_object,  \
      &_##fixture_name##_##variant_name##_object);	               \
  }                                                                \
  const FIXTURE_VARIANT(fixture_name)                              \
    _##fixture_name##_##variant_name##_variant =

```

Let's preprocess them.
```c
// Assumptions
fixture_name = "fixtureName"
variant_name = "variantName"

#define FIXTURE_DATA(datatype_name)   struct _test_data_fixtureName
#define FIXTURE_VARIANT(fixture_name) struct _fixture_variant_fixtureName


#define FIXTURE(fixture_name)                                     \
  struct _fixture_variant_fixtureName;                            \
                                                                  \
  static struct __fixture_metadata _fixtureName_fixture_object =  \
    { .name =  "fixtureName", };                                  \
                                                                  \
  static void                                                     \
  __attribute__((constructor(KSELFTEST_PRIO_TEST)))               \
  _register_fixtureName_data(void)                                \
  {                                                               \
    __register_fixture(&_fixtureName_fixture_object);             \
  }                                                               \
                                                                  \
  struct _test_data_fixtureName                                   \


#define FIXTURE_SETUP(fixture_name)                               \
  static void fixtureName_setup(                                  \
    struct __test_metadata                      /* ARG1 */        \
      __attribute__((unused))*  _metadata,                        \
                                                                  \
    struct _test_data_fixtureName               /* ARG2 */        \
      __attribute__((unused))*  self,                             \
                                                                  \
    const struct _fixture_variant_fixtureName   /* ARG3 */        \
      __attribute__((unused))*  variant)


#define FIXTURE_TEARDOWN(fixture_name)                            \
  static const bool fixtureName_teardown_parent;                  \
  __FIXTURE_TEARDOWN(fixture_name)

#define FIXTURE_TEARDOWN_PARENT(fixture_name)                     \
  static const bool fixtureName_teardown_parent = true;           \
  __FIXTURE_TEARDOWN(fixture_name)


#define __FIXTURE_TEARDOWN(fixture_name)                          \
	static void fixtureName_teardown(                               \
		struct __test_metadata                      /* ARG1 */        \
      __attribute__((unused))*  _metadata,                        \
                                                                  \
		struct _test_data_fixtureName               /* ARG2 */        \
      __attribute__((unused))*  self,                             \
                                                                  \
		const struct _fixture_variant_fixtureName   /* ARG3 */        \
			__attribute__((unused))*  variant
  )


#define FIXTURE_VARIANT_ADD(fixture_name, variant_name)           \
	extern const struct _fixture_variant_fixtureName                \
		_fixtureName_variantName_variant;                             \
                                                                  \
	static struct __fixture_variant_metadata                        \
		_fixtureName_variantName_object =                             \
		{                                                             \
      .name = "variantName",                                      \
		  .data = &_fixtureName_variantName_variant                   \
    };                                                            \
                                                                  \
	static void __attribute__((constructor(KSELFTEST_PRIO_TEST)))   \
		_register_fixtureName_variantName(void)                       \
	{                                                               \
		__register_fixture_variant(&_fixtureName_fixture_object,      \
			&_fixtureName_variantName_object);                          \
	}                                                               \
                                                                  \
	const struct _fixture_variant_fixtureName                       \
		_fixtureName_variantName_variant =
```

### FIXTURE_SETUP and FIXTURE_TEARDOWN

They are just function header declarer. The body is provided by the programmer.

`FIXTURE_SETUP` is like a `pre_test()`, while `FIXTURE_TEARDOWN` is the cleanup function.

```c
// Standalone Sub-Tests
__test_metadata->teardown_fn = NULL;

// Fixture-Based Sub-Tests
__test_metadata->teardown_fn = &wrapper_fixtureName_testName_teardown;
```

`fixtureName_teardown_parent` in `FIXTURE_TEARDOWN` indicates whether this function should run in the child process 1 (`true`) or 2 (`false`).
  - Since it goes on static storage, it is already 0, i.e. NULL, so remains unset in `FIXTURE_TEARDOWN`, while `FIXTURE_TEARDOWN_PARENT` sets it.
  - Remember `no_teardown`? It is compared against `fixtureName_teardown_parent`, before `teardown_fn()` is invoked. We will discuss it soon.

### FIXTURE_DATA and FIXTURE_VARIANT

They are just struct name declarer. The layout is provided by the programmer.

`FIXTURE_DATA` doesn't expect a curly-brace body. The layout is provided to `FIXTURE()` instead, which calls this macro as the last thing, without a semi-colon, which is kinda weird.

`FIXTURE_VARIANT` does expects a body, and it is provided to itself, unlike `FIXTURE_DATA`, and `FIXTURE` simply consists a forward declaration of it. The question is, why the same can't be done for `FIXTURE_DATA`? For example, what harm is in doing this?

```c {collapsed} {no-read-time}
#define FIXTURE(fixture_name)       \
  FIXTURE_DATA(fixture_name);       \
  FIXTURE_VARIANT(fixture_name);    \

  /* __fixture_metadata object creation */
  /* _register_ fn definition */

FIXTURE_DATA(fixture_name){
  property_1;
  property_n;
};

FIXTURE_VARIANT(fixture_name){
  property_1;
  property_n;
};
```

Also, if you notice, `FIXTURE_DATA` and `FIXTURE_VARIANT` are designed such that they can be created once per fixture only. How?
  - Because they only take `fixture_name` as an argument.
  - If multiple fixture data or variant layouts were allowed, the macros would accept a second `name` argument.

Why not multiple? No idea.

### FIXTURE()

The first line is a forward declaration to a fixture variant structure.

Next we define a `__fixture_metadata` object for this fixture.

Then we define a wrapper function that calls `__register_fixture` that puts this fixture in the linked list of fixtures before the `main()` runs.

Last, we define a fixture data structure whose layout is expected from the caller.

### FIXTURE_VARIANT_ADD()

The first line declares a variable of type `FIXTURE_VARIANT(fixture_name)`. The question is why `extern`.
  1. `FIXTURE_VARIANT_ADD` would always come after `FIXTURE` and `FIXTURE_VARIANT` in any sane setup. So by the time it is called, the definition already exists.
  2. The last line in `FIXTURE_VARIANT_ADD` is supposed to receive the body of this declaration, i.e., the configuration set. How will you pass it if the layout doesn't exist?

Try compiling this:
```c
/* main.c */
int x;
x = 5;
```

```bash
$ gcc main.c -o main
main.c:2:1: warning: data definition has no type or storage class
   2 | x = 5;
     | ^
main.c:2:1: error: type defaults to ‘int’ in declaration of ‘x’ [-Wimplicit-int]
```

Modern GCC does not allow defining a global variable without a type or storage class. That's why the forward declaration uses an `extern` to refer to the actual definition below.

If we build with `c89`, it will treat it as a warning only, and the build will succeed. We can pass `-w` as well to suppress this warning!
```bash
$ gcc -std=c89 -Wno-implicit-int main.c -o main
main.c:2:1: warning: data definition has no type or storage class
    2 | x = 5;
      | ^

$ gcc -std=c89 -Wno-implicit-int -w main.c -o main
```

Anyways, it creates a `__fixture_variant_metadata` object and a function to register this variant before `main()`, followed by the actual definition of the variant.

---

Fixture variants are completely optional, but `FIXTURE` always creates the forward declaration. So how does it even build?

Try compiling this:
```c
/* main.c */
#include <stdio.h>

struct xyzABC;

int main(void){
  printf("A very important msg: %s\n", "the build succeeded!");
}
```

```bash
$ gcc main.c -o main
$ ./main
A very important msg: the build succeeded!
```

As long as this forward declaration is not used, there is no problem. The programmer will never do it, unless they don't want their test to build.

As far as the setup/teardown functions are concerned, we can simply pass `NULL` and we will be good.

---

That's the entire lifecycle of a fixture.

Now ask yourself, "what is daunting here"? Our situation made them daunting as we are seeing this for the first time. That's it.

What is coming next is even more daunting than all of this combined. But, we know the drill. Preprocess it, and it will all make sense.

---

It's time to see how a fixture-based sub-test is created.

## Creating a Fixture-based Sub-test

This is done using the `__TEST_F_IMPL` macro. We have three frontends to it.
```c
#define TEST_F(fixture_name, test_name) \
  __TEST_F_IMPL(fixture_name, test_name, -1, TEST_TIMEOUT_DEFAULT)

#define TEST_F_TIMEOUT(fixture_name, test_name, timeout) \
  __TEST_F_IMPL(fixture_name, test_name, -1, timeout)

#define TEST_F_SIGNAL(fixture_name, test_name, signal) \
  __TEST_F_IMPL(fixture_name, test_name, signal, TEST_TIMEOUT_DEFAULT)
```

This is `__TEST_F_IMPL`, just like `__TEST_IMPL`.

```c {collapsed} {no-read-time}
#define __TEST_F_IMPL(fixture_name, test_name, signal, tmout) \
	static void fixture_name##_##test_name( \
		struct __test_metadata *_metadata, \
		FIXTURE_DATA(fixture_name) *self, \
		const FIXTURE_VARIANT(fixture_name) *variant); \
	static void wrapper_##fixture_name##_##test_name( \
		struct __test_metadata *_metadata, \
		struct __fixture_variant_metadata *variant) \
	{ \
		/* fixture data is alloced, setup, and torn down per call. */ \
		FIXTURE_DATA(fixture_name) self_private, *self = NULL; \
		pid_t child = 1; \
		int status = 0; \
		/* Makes sure there is only one teardown, even when child forks again. */ \
		_metadata->no_teardown = mmap(NULL, sizeof(*_metadata->no_teardown), \
			PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0); \
		*_metadata->no_teardown = true; \
		if (sizeof(*self) > 0) { \
			if (fixture_name##_teardown_parent) { \
				self = mmap(NULL, sizeof(*self), PROT_READ | PROT_WRITE, \
					MAP_SHARED | MAP_ANONYMOUS, -1, 0); \
			} else { \
				__kselftest_memset_safe(&self_private, 0, sizeof(self_private)); \
				self = &self_private; \
			} \
		} \
		_metadata->variant = variant->data; \
		_metadata->self = self; \
		/* _metadata and potentially self are shared with all forks. */ \
		child = fork(); \
		if (child == 0) { \
			fixture_name##_setup(_metadata, self, variant->data); \
			/* Let setup failure terminate early. */ \
			if (_metadata->exit_code) \
				_exit(0); \
			*_metadata->no_teardown = false; \
			fixture_name##_##test_name(_metadata, self, variant->data); \
			_metadata->teardown_fn(false, _metadata, self, variant->data); \
			_exit(0); \
		} else if (child < 0 || child != waitpid(child, &status, 0)) { \
			ksft_print_msg("ERROR SPAWNING TEST GRANDCHILD\n"); \
			_metadata->exit_code = KSFT_FAIL; \
		} \
		_metadata->teardown_fn(true, _metadata, self, variant->data); \
		munmap(_metadata->no_teardown, sizeof(*_metadata->no_teardown)); \
		_metadata->no_teardown = NULL; \
		if (self && fixture_name##_teardown_parent) \
			munmap(self, sizeof(*self)); \
		if (WIFEXITED(status)) { \
			if (WEXITSTATUS(status)) \
				_metadata->exit_code = WEXITSTATUS(status); \
		} else if (WIFSIGNALED(status)) { \
			/* Forward signal to __wait_for_test(). */ \
			kill(getpid(), WTERMSIG(status)); \
		} \
	} \
	static void wrapper_##fixture_name##_##test_name##_teardown( \
		bool in_parent, struct __test_metadata *_metadata, \
		void *self, const void *variant) \
	{ \
		if (fixture_name##_teardown_parent == in_parent && \
				!__atomic_test_and_set(_metadata->no_teardown, __ATOMIC_RELAXED)) \
			fixture_name##_teardown(_metadata, self, variant); \
	} \
	static struct __test_metadata *_##fixture_name##_##test_name##_object __maybe_unused; \
	static void __attribute__((constructor(KSELFTEST_PRIO_TEST))) \
			_register_##fixture_name##_##test_name(void) \
	{ \
		struct __test_metadata *object = mmap(NULL, sizeof(*object), \
			PROT_READ | PROT_WRITE, MAP_SHARED | MAP_ANONYMOUS, -1, 0); \
		object->name = #test_name; \
		object->fn = &wrapper_##fixture_name##_##test_name; \
		object->fixture = &_##fixture_name##_fixture_object; \
		object->teardown_fn = &wrapper_##fixture_name##_##test_name##_teardown; \
		object->termsig = signal; \
		object->timeout = tmout; \
		_##fixture_name##_##test_name##_object = object; \
		__register_test(object); \
	} \
	static void fixture_name##_##test_name( \
		struct __test_metadata __attribute__((unused)) *_metadata, \
		FIXTURE_DATA(fixture_name) __attribute__((unused)) *self, \
		const FIXTURE_VARIANT(fixture_name) \
			__attribute__((unused)) *variant)
```

Before it overpowers us, let's preprocess it.

```c
// Assumptions
fixture_name = "fixtureName"
test_name    = "testName"

#define __TEST_F_IMPL(fixture_name, test_name, signal, tmout)           \
                                                                        \
	static void fixtureName_testName(                                     \
		struct __test_metadata*  _metadata,                                 \
		struct _test_data_fixtureName*  self,                               \
		const struct _fixture_variant_fixtureName* variant                  \
  );                                                                    \
                                                                        \
	static void wrapper_fixtureName_testName(                             \
		struct __test_metadata* _metadata,                                  \
		struct __fixture_variant_metadata* variant                          \
  ){                                                                    \
		/* fixture data is alloced, setup, and torn down per call. */       \
		struct _test_data_fixtureName self_private, *self = NULL;           \
                                                                        \
		pid_t child  = 1;                                                   \
		int   status = 0;                                                   \
                                                                        \
		/* Makes sure there is only one teardown,
       even when the child forks again. */                              \
		_metadata->no_teardown = mmap(                                      \
      NULL, sizeof(*_metadata->no_teardown),                            \
    	PROT_READ  | PROT_WRITE,                                          \
      MAP_SHARED | MAP_ANONYMOUS,                                       \
      -1, 0                                                             \
    );                                                                  \
		*_metadata->no_teardown = true;                                     \
                                                                        \
		if (sizeof(*self) > 0) {                                            \
			if (fixtureName_teardown_parent) {                                \
				self = mmap(                                                    \
          NULL, sizeof(*self),                                          \
          PROT_READ  | PROT_WRITE,                                      \
					MAP_SHARED | MAP_ANONYMOUS, -1, 0                             \
        );                                                              \
			}                                                                 \
      else {                                                            \
				__kselftest_memset_safe(                                        \
          &self_private, 0,                                             \
          sizeof(self_private)                                          \
        );                                                              \
				self = &self_private;                                           \
			}                                                                 \
		}                                                                   \
                                                                        \
		_metadata->variant = variant->data;                                 \
		_metadata->self    = self;                                          \
                                                                        \
		/* _metadata and potentially self are shared with all forks. */     \
		child = fork();                                                     \
		if (child == 0) {                                                   \
			fixtureName_setup(_metadata, self, variant->data);                \
                                                                        \
			/* Let setup failure terminate early. */                          \
			if (_metadata->exit_code)                                         \
				_exit(0);                                                       \
                                                                        \
			*_metadata->no_teardown = false;                                  \
			fixtureName_testName(_metadata, self, variant->data);             \
			_metadata->teardown_fn(false, _metadata, self, variant->data);    \
			_exit(0);                                                         \
		}                                                                   \
                                                                        \
    else if (child < 0 || child != waitpid(child, &status, 0)) {        \
			ksft_print_msg("ERROR SPAWNING TEST GRANDCHILD\n");               \
			_metadata->exit_code = KSFT_FAIL;                                 \
		}                                                                   \
                                                                        \
		_metadata->teardown_fn(true, _metadata, self, variant->data);       \
		munmap(_metadata->no_teardown, sizeof(*_metadata->no_teardown));    \
		_metadata->no_teardown = NULL;                                      \
                                                                        \
		if (self && fixtureName_teardown_parent)                            \
			munmap(self, sizeof(*self));                                      \
                                                                        \
		if (WIFEXITED(status)) {                                            \
			if (WEXITSTATUS(status))                                          \
				_metadata->exit_code = WEXITSTATUS(status);                     \
		}                                                                   \
    else if (WIFSIGNALED(status)) {                                     \
			/* Forward signal to __wait_for_test(). */                        \
			kill(getpid(), WTERMSIG(status));                                 \
		}                                                                   \
	}                                                                     \
                                                                        \
	static void wrapper_fixtureName_testName_teardown(                    \
		bool in_parent,                                                     \
    struct __test_metadata *_metadata,                                  \
		void *self,                                                         \
    const void *variant                                                 \
  ){                                                                    \
		if (                                                                \
      fixtureName_teardown_parent == in_parent &&                       \
      !__atomic_test_and_set(_metadata->no_teardown, __ATOMIC_RELAXED)  \
    )                                                                   \
			fixtureName_teardown(_metadata, self, variant);                   \
	}                                                                     \
                                                                        \
	static struct __test_metadata*                                        \
  _fixtureName_testName_object __maybe_unused;                          \
                                                                        \
	static void                                                           \
  __attribute__((constructor(KSELFTEST_PRIO_TEST)))                     \
  _register_fixtureName_testName(void)                                  \
	{                                                                     \
		struct __test_metadata* object = mmap(                              \
      NULL, sizeof(*object),                                            \
			PROT_READ  | PROT_WRITE,                                          \
      MAP_SHARED | MAP_ANONYMOUS,                                       \
      -1, 0                                                             \
    );                                                                  \
                                                                        \
		object->name    = "testName";                                       \
		object->fn      = &wrapper_fixtureName_testName;                    \
		object->fixture = &_fixtureName_fixture_object;                     \
                                                                        \
		object->teardown_fn = &wrapper_fixtureName_testName_teardown;       \
                                                                        \
		object->termsig = signal;                                           \
		object->timeout = tmout;                                            \
		_fixtureName_testName_object = object;                              \
		__register_test(object);                                            \
	}                                                                     \
                                                                        \
	static void fixtureName_testName(                                     \
		struct __test_metadata                                              \
      __attribute__((unused)) *_metadata,                               \
                                                                        \
		FIXTURE_DATA(fixture_name)                                          \
      __attribute__((unused)) *self,                                    \
                                                                        \
		const struct _fixture_variant_fixtureName                           \
      __attribute__((unused))* variant                                  \
  )
```

> *It looks substantially better, right? Anyways. It's time to understand what it is doing.*
