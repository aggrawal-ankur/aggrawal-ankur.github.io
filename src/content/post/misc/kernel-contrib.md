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

# The Process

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
