---
title: "Navigating The Linux Kernel Contribution Process"
publishDate: "2026-12-21"
# updatedDate: "2026-M-D"
description: "A guide by a beginner for a beginner."
tags: [ linux ]
draft: false
---

# Premise

If you want to contribute into the Linux Kernel, you are generally recommended to read the articles on [*kernel.org*](https://www.kernel.org/doc/html/latest/). These articles document the entire contribution process.

I am applying to the Linux Kernel Mentorship Program, so naturally I have gone through these documents. However, I had some troubles going through them.

As mentioned already, these documents are authoritative and comprehensive, so they are best for anyone looking to contribute into the kernel. They inform a contributor with all the details they are entitled to know to set their expectations right before touching the kernel, which is why most of them are really long and detailed.

However, this sheer amount of detailing is also what made them intimidating to me as a beginner. For context, there are a total of X articles that explain the contribution process.

Because I have gone through each of them myself, I know that they aren't random words put together. The kernel is in development for over 30 years now, with thousands of developers. Over these years, a lot has happened that has contributed to the current state of the contribution process. Each of these articles explain a part of the overall process and deeply stress on certain points.

If I understood the articles right, as a contributor, I am expected to read and internalize them properly so that I have the right expectations about the process. I believe this is the case because the articles repeatedly mention to understand these things properly in order to be not frustrated about it later.

I understand that not all of the articles are required to be understood as a prerequisite, but as a beginner, it is really hard for me to determine "what is a must" and "what could be deferred".

The articles mention that the community is flexible, that a mistake is not the end of the world. However, the phrasing some times is daunting enough to bury this message in anxiety.

I understand that these articles are written for everyone, so they can be a bit overwhelming for beginners, and this is what I'd like to start my Linux Kernel contribution journey with. I want to simplify this process for myself and other beginners like me.

Everything here is derived from the articles in the official kernel documentation and my own experience of applying these to get my first patch accepted into the kernel. However, I want to clarify that I am also a beginner, so it is possible that my understanding of the process is incomplete or incorrect at places, in which case I'd appreciate if you could point it out so that I can correct it.

***Please note that every step in this journey is equally important. There is no step where you have to pay extra attention as every single step demands it. As we will go through the process, this statement would be automatically proved.***

Before we dive into the process, we have to understand how the Linux kernel is organized from the perspective of its development.

# The Organization of The Kernel

It starts with cloning the Linux kernel source tree (repository). There are multiple source trees, and this is where we will start our journey.

Briefly, there are 4 kinds of trees.
  1. The mainline tree (which is divided into several release cycles).
  2. The stable tree (which can be short term, or long-term support).
  3. The linux-next tree.
  4. The subsystem-specific trees, which are further divided into maintainer trees and subsystem next tree(s).

To understand their existence, we need to understand how a solution is delivered and what happens once it is stress-tested and accepted.

The kernel is huge, so it is divided into several subsystems. Each subsystem is governed by a set of maintainers who have expertise in that subsystem. These maintainers have their own copy of the source tree, called **maintainer-specific trees**.

Every proposed solution is associated with a particular subsystem. When it is submitted, the relevant subsystem maintainers and other domain experts review the solution. If it has merit, it undergoes scrutiny and is improvised through several iterations and thoroughly tested, before it is accepted by a maintainer who merges it into their tree.

When the time comes, the subsystem maintainers provide these solutions to Linus Torvalds, who merges them into the mainline tree. These mainline trees are then distributed as stable and long-term (LTS) trees, which are managed by Greg KH and Sasha Levin.

This tiered process ensures that each improvement is thoroughly tested and verified by domain experts, as at this scale, Linus alone can not be an expert in everything.

Let's dive deeper into each of these categories of trees.

---

The Linux kernel uses a loosely time-based, rolling release development model, where a new major kernel release happens every two or three months.

This two or three month period is called a ***development cycle***, which is divided into two phases.
  1. ***Merge Window***, where Linus Torvalds accept submissions from the subsystem maintainers. Both bug fixes and new features are accepted here. This lasts for about 2 weeks.
  2. ***Stabilization***, where the community works on fixing bugs and stabilizing the current mainline tree. A submission that introduces a new features isn't accepted here. This lasts for about 6-8 weeks, and each week, a release candidate is released. This goes up to 6-8 releases, before the next mainline kernel is released from these changes.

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

These stable trees are bug-fix only, and new stable versions are released when substantial changes are accumulated.

**Long term releases** are stable releases selected for long-term maintenance to provide critical bug fixes for older kernel trees. Unlike the regular stable releases which are maintained for a few months, long-term releases are maintained for 2 years or more.

So, the current mainline tree is marked by `major.minor-rcN`. This undergoes release cycles and finally becomes `major.minor`, which is a stable release. These stable releases undergo bug fixing and new stable versions are named as `major.minor.N`. On the other hand, the kernel enters the development cycle again for next release.

---

The mainline kernel stops taking new features after the merge window. That does not imply new submissions can not come. The question is, how we are supposed to manage this continuous influx of submissions alongside the development cycle! This is where the **next trees** come into the picture.

When a solution is accepted by a subsystem maintainer, it goes into their own tree. As discussed, there can be more than one maintainer per-subsystem, so one tree per maintainer.

Every subsystem has a **next tree**, which is updated by its maintainers with all the new submissions they have accepted, on a regular basis. It is like a queue.

Even when the submission is technically accepted by the subsystem maintainers, the kernel is constantly in development, and it is possible that it introduces a problem somewhere else. Various automatic bots and CI systems test them regularly. Moreover, there is a tree called `linux-next` which contains accepted submissions from all the subsystem specific next trees. These automated checks ensure that an improvement doesn't introduce a problem anywhere else in the kernel.
> *`linux-next` is only used for testing.*

By the time the merge window opens again, the submissions are tested enough and the maintainers forward them to Linus Torvalds. These submissions go from the next tree of the subsystem.

Because they are thoroughly tested both by domain experts and automated systems, these submissions are likely to be accepted, unless they introduce a regression or any other issue, in which case, the submission is sent back for further development.

---

Achieving this perfection is hard, so exceptions exist. For example, some regressions are left unresolved in order to avoid the delay in the release cycle.

You can notice that being a maintainer is not an easy job at all. It doesn't even look easy, let alone being one. Next we will explore the contributor side of it. That will show you why we need to read those articles to get our submission accepted.


# The Process At A Glance

The process could be divided into three phases: "development", "submission" and "acceptance", where communication is the central piece.

The communication happens over email and all the emails are sent to a mailing list, so they are public, unless one-to-one communication is used. Therefore, it is important for us to be thoughtful while communicating. They are hosted on [*lore.kernel.org*](https://lore.kernel.org/).

There are multiple mailing lists. Some of them are general, while others are subsystem specific. For example, the `kvm@vger.kernel.org` mailing list is for KVM, while the `stable@vger.kernel.org` mailing list is for stable kernel development.
> *More on this later.*

Generally, a contribution starts with identifying an area to improve. This could be done by the contributor alone, or by discussing it with the community to understand the problem better.

Improving the kernel is not a simple process. Moreover, coming on a solution is not enough; coming on a solution which is acceptable to the community is the next challenge.

The improvement has to survive the scrutiny of a community which is filled with various domain experts with years and decades of experience, along with automated systems that are engineered to ensure that additions made to the kernel are safe enough not to break it.

Therefore, it is advised to hold discussions with the community throughout the process to ensure that we are on the right track. It is possible that what we consider an improvement is already present somewhere in the kernel, or it goes against the principles of the kernel, and these domain experts point it out, so that everyone involved in the process spends their finite time, energy and attention on the right thing.

Hence, kernel development is an iterative process.

Once we have a solution, we move on to the next phase, i.e. communicating it with the community.

The solution contains more than just the code. It includes the problem, why it is a problem, all the proofs to support our claim, the proposed solution, and the changes made to the code to implement it.

This whole package is what a solution is, and putting it in front of the community for review is what a submission is. This submission is an engineering problem in itself, which we will talk about later.

The community reviews the submission, gives us important feedback, reveals blind spots in our solution, asks more questions to understand it better, and often asks us to improve the solution.

Once the feedback is received, the process of development starts again, followed by submission. This cycle continues until the community is satisfied with the solution. There is no fixed number of iterations. It solely depends on the complexity of the problem, the design of the solution, and the surprises that the kernel has, thanks to the sheer volume of it.

Once the community is satisfied, the submission is considered good enough to be accepted, and it is accepted. Generally, the contributor's job ends here, but it's not always the case.

The kernel is huge, and it is possible that the solution creates a problem somewhere else in the kernel. This is called a regression. Although the development and submission process is rigorous enough to minimize these chances, they are never zero. When this happens, the contributor is notified about it.

The trio follows a strict standard, which is expected to be well understood and followed by the contributor. A violation is not welcomed.

However, it is not all RED. The community is friendly and supportive. However, earning that is important. There is a difference between an accidental slip while juggling the process, versus a problem that could have been avoided with a little more diligence. One is understandable, the other isn't.

That's what those articles are for. That's why those articles are so long and detailed, so that they can inform you with everything that is expected by the community.

Often times, the root of all the frustration and agony is that we didn't go through the expected rules properly. That's what these articles basically stress upon.

Maintainers are human too. They have a daily job, a family, etc. They receive multiple contributions of varied stakes every single day. Obviously, in such a scenario, the priority would be to resolve high priority issues first, followed by the rest. That's why these rules are formalized, so that the contributor can ensure that they organize their submission such that it requires minimum possible effort for the community to validate and accept it.

If a submission doesn't follow them, it only increases the burden and the likelihood of it being dropped, even if it had real value. That's why it is important to understand this process, so that we can be a good participant in this community.

It ensures that our time, energy and attention doesn't go wasted, and that starts by ensuring that we don't waste the community's time, energy and attention.

Let's dive into the details.

# The Development Phase (Code Principles)

It starts with a motivated and disciplined individual to improve a part of the Linux kernel. These attributes are quintessential here.

It starts with identifying an area to improve. The improvement could be a bug fix, a missing feature, a performance issue, anything.

Next comes understanding that improvement. Asking a few questions help here immensely.
  1. What is the severity of it?
  2. What systems are probably affected from it?
  3. How the kernel is not addressing it right now?
  4. Does the kernel already have the associated code, but somewhere else in the kernel?

These questions help to understand the idea better.

The next step is to gather all the information that would be helpful while communicating this improvement with the community. This includes
  1. A well researched argument.
  2. A reliable way to reproduce the problem.
  3. Statistics, benchmarks, logs, and anything to strengthen our proposed idea.
  4. A proposed solution that is in line with the expected standards. It doesn't have to be the best, and the docs warn to not be too attached to your solution, as it is certain to be improved by the community's feedback.
  5. Test the solution and quantify the improvements the proposed solution makes, with logs and benchmarks.
  6. The solution must be reproducible by others.
  7. Potential gotchas that you have skipped or aren't sure about because it is not your domain expertise.

It is possible that we might not be able to establish everything ourselves. The docs recommend to open a discussion with the community, before diving further into it. This is useful to direct your time, energy and attention on problems that are really problems in the view of the community.

Because there are so many people contributing to the kernel, it is possible that someone is already working on it, so it is recommended to check the mailing list before going any further. It is also possible for your communication to get lost for a variety of reasons, in which case, it is recommended to keep honing your idea and keep the communication line open.

The community gives us feedback and we take it to improve the solution. It is possible that the communication was before any solution, so we start to work on the solution.

The significance of an improvement is dependent on a lot of factors. There are minute changes, or one line changes, or changes that touch multiple files. However, a meaningful improvement always requires you to understand the code base, so it is always rewarding in that sense.

Ensure that the change follows the standards established by the kernel. If it doesn't follow them, it is likely to be rejected, and the community is very clear about it. Then we prepare to send it to the community for a review.

As discussed, perfection is hard to achieve, so we aim for the best.

# Engineering The Patch (and send)

The overall solution (the code diff, logs, benchmarks, ideas, questions, etc) that we send to the mailing list is called a patch.

# After The First Patch (and beyond)

Now the patch has to survive the community review. Because of the number of domain experts, the patch is heavily scrutinized for probable regressions and edge cases, which is a good thing.

However, sometimes, the feedback can be a little overwhelming, or can look like too blunt. As the docs say, the community is remarking your work, not you as a person. I mean, that's what a review is about. If it is good, it is good. If it is bad, it is bad. That's it. Taking that advice and improving the patch is what we do.

The length of this process is variable. For minor fixes, it could be a few days. For more significant changes, it could take weeks or months. Sometimes, it could take years. Yeah, it is not an overstatement.

This process could also be affected by things like maintainer availability, workload, merge window, holidays, etc, apart from the quality and complexity of the patch itself. Remember, the maintainer has a lot on their plate. It is not just about seeing your patch. There are lots of patches to start with, then their office work, other kernel related work, family, etc. So, even if you craft a good patch, it is still very much possible to get unnoticed.

Understanding this part prevents you from scratching your head in frustration and doubting yourself. You can do everything right and yet get unnoticed.

Once a maintainer accepts our path, it shows in their tree and the subsystem's next tree. However, it doesn't end here. When the merge window opens, the maintainer sends these patches to Linus Torvalds. If he accepts them, they make their way to the mainline kernel. But even then, it is not the end. They are then tested thoroughly, and if any issues arise, they are sent back to the developer for fixing.

It is possible that your patch gets lost, but patchwork helps you with that. We can make a polite follow up after a week or two.

Feedback is the core of a patch review. It is possible that the feedback is negative enough that we have to change substantial parts of our change. This could be frustrating and saddening, and the docs specifically warn about it. It is important to focus on the problem itself, whatever change leads to a solution.

Don't be hesitant to ask questions.

# After Acceptance

# Comms
