---
title: "Navigating The Linux Kernel Contribution Process"
publishDate: "2026-12-21"
# updatedDate: "2026-M-D"
description: "A guide by a beginner for a beginner."
tags: [ linux ]
draft: false
---

# Premise

If you want to contribute into the Linux Kernel, you are generally recommended to read the articles on [*kernel.org*](https://www.kernel.org/doc/html/latest/). These articles document the whole Linux Kernel development and contribution process.

I am applying to the Linux Kernel Mentorship Program, so naturally I have gone through these documents. However, I had some troubles going through them.

As mentioned already, these documents are authoritative and comprehensive, so they are best for anyone looking to contribute into the kernel. They inform a contributor with all the details they are entitled to know to set their expectations right before touching the kernel, which is why most of them are really long and detailed.

However, this sheer amount of detailing is also what made them intimidating to me as a beginner. For context, there are a total of X articles associated with the development and contribution process.

Because I have gone through each of them myself, I know that they aren't random words put together. The kernel is in development for over 30 years now, with thousands of developers. Over these years, a lot has happened that has contributed to the current state of the development and contribution process. Each of these articles explain a part of the overall process and deeply stress on certain points.

If I understood the articles right, as a contributor, I am expected to read and internalize them properly so that I have the right expectations about the process. I believe this is the case because the articles repeatedly mention to understand these things properly in order to be not frustrated about it later.

I understand that not all of the articles are required to be understood as a prerequisite, but as a beginner, it is really hard for me to determine "what is a must" and "what could be deferred".

The articles mention that the community is flexible, that a mistake is not the end of the world. However, the phrasing some times is daunting enough to bury this message in anxiety.

I understand that these articles are written for everyone, so they can be a bit overwhelming for beginners, and this is what I'd like to start my Linux Kernel contribution journey with. I want to simplify this process for myself and other beginners like me.

Everything here is derived from the articles in the official kernel documentation and my own experience of applying these to get my first patch accepted into the kernel.

Let's start our journey into the Linux Kernel.

# The Process At A Glance

As named already, the process could be divided into two phases: "development" and "submission". However, these two phases aren't independent or sequential. They represent a cycle, at best.

The development phase is all about problems and solutions.
  1. Identifying a problem.
  2. Understanding that it really is a problem.
  3. Understanding the severity of it, and the probable systems affected from it.
  4. Reproducing the problem.
  5. Coming up with a solution.

Once we have a solution, we move on to the next phase, i.e. communicating it with the community.

The solution contains more than just the code. It includes the problem, why it is a problem, all the proofs to support our claim, the proposed solution, and the changes made to the code to implement it.

This whole package is what a solution is, and putting it in front of the community for review is what a submission is. This submission is an engineering problem in itself, which we will talk about later.

The community reviews the submission, gives us important feedback, reveals blind spots in our solution, asks more questions to understand it better, and often asks us to improve the solution.

Once the feedback is received, the process of development starts again, followed by submission. This cycle continues until the community is satisfied with the solution. There is no fixed number of iterations. It solely depends on the complexity of the problem, the design of the solution, and the surprises that the kernel has, thanks to the sheer volume of it.

Once the community is satisfied, the submission is considered good enough to be accepted, and it is accepted. Generally, the contributor's job ends here, but it's not always the case.

The kernel is huge, and it is possible that the solution creates a problem somewhere else in the kernel. This is called a regression. Although the development and submission process is rigorous enough to minimize these chances, they are never zero. When this happens, the contributor is notified about it.

While communication is not a dedicated phase in this process, it is as significant as the actual phases.

The trio follows a strict standard, which is expected to be well understood and followed by the contributor. A violation is not welcomed.

However, it is not all RED. The community is friendly and supportive. However, earning that is important. There is a difference between an accidental slip while juggling the process, versus a problem that could have been avoided with a little more diligence. One is understandable, the other isn't.

That's what those articles are for. That's why those articles are so long and detailed, so that they can inform you with everything that is expected by the community.

Often times, the root of all the frustration and agony is that we didn't go through the expected rules properly. That's what these articles basically stress upon.

Maintainers are human too. They have a daily job, a family, etc. They receive multiple contributions of varied stakes every single day. Obviously, in such a scenario, the priority would be to resolve high priority issues first, followed by the rest. That's why these rules are formalized, so that the contributor can ensure that they organize their submission such that it requires minimum possible effort for the community to validate and accept it.

If a submission doesn't follow them, it only increases the burden and the likelihood of it being dropped, even if it had real value. That's why it is important to understand this process, so that we can be a good participant in this community.

It ensures that our time, energy and attention doesn't go wasted, and that starts by ensuring that we don't waste the community's time, energy and attention.

Let's dive into the details.

# The Development Phase

It starts with cloning the Linux kernel source tree (repository). There are multiple source trees, and this is where we will start our journey.

Briefly, there are 4 kinds of trees.
  1. The mainline tree (which is divided into several release cycles).
  2. The stable tree (which can be short term, or long-term support).
  3. The linux-next tree.
  4. The subsystem-specific trees, which are further divided into maintainer trees and next trees.

To understand their existence, we need to understand how a solution is delivered to the community and what happens once it is stress-tested and accepted.

The kernel is huge, so it is divided into several subsystems. Therefore, every proposed solution is associated with a particular subsystem. Each subsystem is governed by a set of maintainers who have the required domain expertise. These maintainers have their own copy of the source tree, called **maintainer-specific trees**.

When a solution is submitted, the maintainers of the associated subsystem and the people who hold expertise in the associated subjects review the solution. If the solution is accepted, a maintainer merges the solution into their tree.

When the time comes, the maintainers provide these solutions to Linus Torvalds, who merges them into the mainline tree.

This tiered process ensures that the quality of submissions is tested thoroughly and domain expertise ensures that the solution is sound, as at this scale, Linus alone can not be an expert in everything, that's why domain experts, i.e. the maintainers, exists.

---

The Linux kernel uses a loosely time-based, rolling release development model, where a new major kernel release happens every two or three months. This two/three month period is called a ***development cycle***.

A development cycle has two phases.
  1. ***Merge Window***, where Linus Torvalds accept submissions from the subsystem maintainers. Both bug fixes and new features are accepted here. This lasts for about 2 weeks.
  2. ***Stabilization***, where the community works on fixing bugs and stabilizing the current mainline tree. A submission that introduces a new features isn't accepted here. This lasts for about 6-8 weeks, and each week, a release candidate is released. This goes up to 6-8 rc releases.

After each development cycle, a new major kernel release happens, which is what becomes the next stable release.

This example is taken from the kernel docs itself.

| Date | Development Cycle |
| ---- | ----------------- |
| Sep 15, 2019 | 5.3 mainline release |
| Sep 30, 2019 | 5.4-rc1, merge window closes |
| Oct 06, 2019 | 5.4-rc2 |
| Oct 13, 2019 | 5.4-rc3 |
| Oct 20, 2019 | 5.4-rc4 |
| Oct 27, 2019 | 5.4-rc5 |
| Nov 03, 2019 | 5.4-rc6 |
| Nov 10, 2019 | 5.4-rc7 |
| Nov 17, 2019 | 5.4-rc8 |
| Nov 24, 2019 | 5.4 mainline release |

  - The `v5.3` mainline kernel was released on Sep 15, which became the next stable release.
  - Sep 16 - Sep 30, which is 2 weeks, is the merge window, where the first release candidate for `v5.4` is worked upon. The output is `v5.4-rc1`.
  - For the next 7 weeks, the bugs in the current release candidate are resolved and the next candidate is released. This is stopped after the 8th candidate release, which becomes the `v5.4` mainline release.
  - This release is marked stable and the next development cycle is started.

These stable trees are maintained by Greg KH and Sasha Levin. These stable releases undergo bug fixing and new stable versions are released when substantial changes are accumulated.

So, the current mainline tree is marked by `major.minor-rcN`. This undergoes release cycles and finally becomes `major.minor`, which is considered a stable release. These stable releases undergo bug fixing and new stable versions are named as `major.minor.N`.

---

The development cycle is quite fixed in its functioning, which is obvious. However, submissions are rarely influenced by the development cycle. I mean, if someone sees an opportunity, they act on it. The question is, how we are supposed to manage this continuous influx of submissions alongside the development cycle? This is where **next trees** come into the picture.

When a solution is accepted by a subsystem maintainer, it goes into their own tree. Often times, there is more than one maintainer per-subsystem. This divides the work and reduces the pressure. Every subsystem has a **next tree**, which is updated by the subsystem maintainers with all the new submissions on a regular basis. It is like queue.

Even when the submission is technically accepted by the subsystem maintainers, various automatic bots and CI systems constantly test them regularly. By the time the merge window opens again, the submissions are tested enough and the maintainers forward them to Linus Torvalds. These submissions go from the next tree of the subsystem.

Because they are thoroughly tested both by domain experts and automated systems, these submissions are likely to be accepted, unless they introduce a regression or any other issue, in which case, the submission is sent back for further development.

Achieving this perfection is hard, so exceptions are there. For example, some regressions are left unresolved in order to avoid the delay in the release cycle.

---

You can already notice that being a maintainer is not an easy job at all. It doesn't even look easy, let alone being one. Next we will explore the contributor side of it. That will show you why we need to read those articles to get our submission accepted.
