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

These documents are authoritative and comprehensive. They inform a contributor with all the details they are supposed to know to set their expectations right before touching the kernel, which is why most of them are really long and detailed.

However, the sheer amount of detailing is also why I felt a little intimidated as a beginner. For context, there are a total of X articles that explain the contribution process.

Because I have gone through each of them myself, I know that they aren't random words put together. The kernel is in development for over 30 years now, with thousands of developers. Over these years, a lot has happened that has contributed to the current state of the contribution process. Each of these articles explain a part of the overall process.

If I understood the articles right, as a contributor, I am expected to read and internalize them properly so that I have the right expectations about the process. I believe this is the case because the articles repeatedly mention to understand these points properly in order to be not frustrated when things don't happen as expected.

I understand that not all of the articles are required to be understood as a prerequisite, but as a beginner, it is really hard for me to determine "what is a must" and "what could be deferred".

The articles mention that the community is flexible, that a mistake is not the end of the world. However, the phrasing some times is daunting enough to bury this message.

I understand that these articles are written for everyone, so they can be a bit overwhelming for beginners, and this is what I'd like to start my Linux Kernel contribution journey with. I want to simplify this process for myself and other beginners like me.

Everything here is derived from the articles in the official kernel documentation and my own experience of applying these to get my first patch accepted into the kernel. However, I want to clarify that I am also a beginner, so it is possible that my understanding of the process is incomplete or incorrect at places, in which case I'd appreciate if you could point it out so that I can correct it.

***Please note that every step in this journey is equally important. There is no step where you have to pay extra attention as every single step demands it. As we will go through the process, this statement would be automatically proved.***

---

The process could be divided into three phases: "development", "submission" and "acceptance", where communication is the central piece.

Each of these phases are described quite well in the kernel docs, but I have observed that the process is quite mixed up.

To understand where we actually right code, we have to understand the types of trees. To understand the types of trees, we have to understand the entire process at a high level.
> *Obviously, this is how I perceived it. Your understanding could be different and better than mine.*

Therefore, we will start with a high level overview of the process through the lens of types of trees. After this, we will dive into each phase separately.

# The Process At A Glance

Briefly, there are 4 kinds of trees, each with a designated purpose.
  1. The mainline tree (which is divided into several release cycles).
  2. The stable tree (which can be short term, or long-term support).
  3. The linux-next tree.
  4. The subsystem-specific trees, which are further divided into maintainer trees and subsystem next tree(s).

To understand their existence, we have to understand how an improvement is delivered and what happens once it is accepted.

---

The kernel is huge, so it is divided into several subsystems. Each subsystem is governed by one or more maintainers with expertise in that subsystem. These maintainers have their own source tree, called **maintainer-specific trees**.

Every improvement is associated with a particular subsystem. After submission, the relevant subsystem maintainers and other domain experts review it. If it has merit, it undergoes further scrutiny and is improvised through several iterations, before it is accepted by a maintainer who merges it into their tree.

When the time comes, the subsystem maintainers provide these improvements to Linus Torvalds, who merges them into the current mainline tree, the final iteration of which is then distributed as **stable trees**, which are managed by Greg KH and Sasha Levin.

This tiered process ensures that each improvement is thoroughly tested and verified by domain experts, as at this scale, Linus alone can not be an expert in everything.

Let's dive deeper into each of these trees.

## The Development Cycle

The Linux kernel uses a loosely time-based, rolling release development model, where a new major kernel release happens every two or three months.

This two or three month period is called a ***development cycle***, which is divided into two phases.
  1. ***Merge Window***, where Linus Torvalds opens submissions from all the subsystem maintainers. Both bug fixes and new features are accepted. This lasts for about 2 weeks.
  2. ***Stabilization***, where the community works on fixing bugs and stabilizing the current mainline tree. A submission that introduces a new feature is not accepted here. This lasts for about 6-8 weeks, and each week, a release candidate is dropped.

The following example demonstrates this development cycle and is taken from the kernel docs.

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

**Long term releases** are stable releases selected for long-term maintenance to provide critical bug fixes for older kernel trees. Unlike the regular stable releases which are maintained for a few months, long-term releases are maintained for a few years.

So, the current mainline tree is marked by `major.minor-rcN`. This undergoes release cycles and finally becomes `major.minor`, which is a stable release. These stable releases undergo bug fixing and new stable versions are named as `major.minor.N`. On the other hand, the kernel enters the development cycle again for the next release.

## Managing Continuous Improvement

The mainline kernel stops taking new features after the merge window. That does not imply new submissions are not allowed. The question is, how we are supposed to manage this continuous influx of submissions alongside the development cycle! This is where the **next trees** come into the picture.

When an improvement is accepted by a subsystem maintainer, it goes into their tree. Every subsystem has at least one **next tree**, which is updated by its maintainers with all the improvements they have accepted. It is like a ***queue***.

The kernel is in constant development, so even though the improvement is technically accepted, it is not guaranteed to land in the mainline kernel, as it might introduce a problem somewhere else in the kernel. Such problems are called regressions.

To mitigate them, various automatic bots and CI systems test the accepted changes regularly. This happens at two levels.
  1. The subsystem next tree. For example, `kvm/next`.
  2. The `linux-next` tree. It pulls accepted submissions from all the subsystem next trees and runs automated checks at the scale of the entire kernel.
     > *It is only used for testing.*

By the time the merge window opens again, every improvement is tested enough and regressions are resolved. Now the maintainers use their subsystem next tree(s) to forward the accepted changes to Linus Torvalds.

Because they are thoroughly tested both by domain experts and automated systems, these submissions are likely to be accepted, unless they introduce a regression or any other issue, in which case, the submission is sent back for further development.

---

Achieving this perfection is hard, so exceptions exist. For example, some regressions are left unresolved in order to avoid the delay in the release cycle.

That is how the entire process is organized. Let's dive into the development phase.

# The Development Phase

It starts with a motivated individual who is determined to understand and improve a part of the Linux kernel. The process is very rigorous and time-consuming.

The journey starts with identifying an area to improve. It could be a simple bug-fix, adding a missing feature, solving a performance issue, adding a new test or updating an existing test, etc.

The "area-to-improve" could be identified in a number of ways. For example:
  1. Using a Linux distribution and encountering a behavior which looks questionable. It is not guaranteed to provide an opportunity, but it is enough to kick start the process.
  2. Reading the source code and coming across a TODO/FIX comment. Again, it is not guaranteed to offer an opportunity, as the comment might be stale.
  3. Probing for a problem manually. I can't comment on this because I am also a beginner.
  4. Using bug discovery platforms like Syzbot/Syzkaller, KernelCI, Bugzilla, Mailing Lists reports, etc.

When an "area-to-improve" is identified, the next step is to verify if someone is already working on it. There are thousands of people, so the chances are substantial enough that someone is already working on it, especially the problems that are publicly visible.

If not, we are ready for the next step, which is to understand the thing we are trying to improve. Based on the idea, it is possible to evaluate the idea ourselves by reading the relevant source code, documentation, mailing list discussion, etc. However, some times, it is complicated enough that we have to reach out to the community to get a better understanding of it.

Asking these questions helps in evaluating an idea.
  1. What is the severity of it?
  2. What systems are probably affected from it?
  3. How the kernel is not addressing it right now?
  4. Does the kernel already have the associated code, but somewhere else in the kernel?

The kernel docs itself recommend to discuss the thing you are trying to improve with the community, so that domain experts could give us relevant feedback. Remember, these people have lots of experience, and they can make our life easier with their feedback.
  1. It is possible that the thing we are trying to improve is not a problem at all.
  2. It is possible that our framing of the improvement is incorrect.
  3. It is possible that our viewpoint of the thing is unnecessarily complex.
  4. It is possible that our understanding of the thing is very shallow and the actual thing is very complex, thus a huge undertaking.
  5. It is possible that our vision of the solution is not aligned with the kernel's overall philosophy.

A discussion with the community ensures that everyone is investing their finite time, energy and attention on the right things.
> *More on this later.*

If the idea is evaluated properly and found to have substantial merit, the next step is to work on it. It usually involves writing code, testing it, and repeating it, until it is good enough to be considered `v1`.

Once we have the `v1`, we move on to the next phase.

# Engineering The Patch

Now we prepare our improvement for the community. We gather all the information that strengthens our suggestive improvement. This includes
  1. A well researched argument.
  2. A reliable way to reproduce the problem.
  3. Statistics, benchmarks, logs, and anything to prove that the deficit is true.
  4. A proposed solution that is in line with the expected standards. It doesn't have to be the best, and the docs warn to not be too attached to your solution, as it is certain to be improved by the community's feedback.
  5. Test the solution and quantify the improvements the proposed solution makes, with logs and benchmarks.
  6. The solution must be reproducible by others.
  7. There must be zero warnings when the kernel is built.
  8. Potential gotchas that you have skipped or aren't sure about because it is not your domain expertise.

This is what we call a **patch**.




There are lots of people looking to contribute, so naturally the volume of conversations is HUGE. It is not unusual for your message to get lost and the docs are very clear about this. There are a lot of things that can affect this.

These maintainers are humans too. They have a job, a family, "me" time, hobbies, etc. The next thing is kernel development. In that, they don't have only one job of looking at proposed improvements. They have other responsibilities too. After this, there are lots of people contributing to the kernel, so the volume of improvements is also huge. Inside that volume are lower and higher priority items.

The responsibilities on a maintainer are therefore immense. Personal issues, health, holidays, merge window time, etc, amplify this. We can do everything right and still our submission might not get the attention it deserves, or any attention at all. The docs are very clear about this.

Therefore, it is important for us to be not emotionally attached with it.

So, how we are supposed to stand out? The only thing that is in our control is to follow the rules established by the community to the best of our ability and be thoughtfully persistent. The rest is simply not in our control.

Our submission should require minimum possible effort for the community to open it. That's the first step. The contents should be structured such that it can be understood quickly.

If a submission doesn't follow them, it only increases the burden and the likelihood of being dropped, even if it had real value. That's why it is important to understand this process, so that we can be a good participant in this community.

# The Development Phase (Code Principles)



The community gives us feedback and we take it to improve the solution. It is possible that the communication was before any solution, so we start to work on the solution.

The significance of an improvement is dependent on a lot of factors. There are minute changes, or one line changes, or changes that touch multiple files. However, a meaningful improvement always requires you to understand the code base, so it is always rewarding in that sense.

Ensure that the change follows the standards established by the kernel. If it doesn't follow them, it is likely to be rejected, and the community is very clear about it. Then we prepare to send it to the community for a review.

As discussed, perfection is hard to achieve, so we aim for the best.

# After The First Patch (and beyond)

Improving the kernel is not a simple process. Moreover, coming on a solution is not enough; coming on a solution which is acceptable to the community is the next challenge.

The improvement has to survive the scrutiny of a community which is filled with various domain experts with years and decades of experience, along with automated systems that are engineered to ensure that additions made to the kernel are safe enough not to break it.

Once the feedback is received, the process of development starts again, followed by submission. This cycle continues until the community is satisfied with the solution. There is no fixed number of iterations. It solely depends on the complexity of the problem, the design of the solution, and the surprises that the kernel has, thanks to the sheer volume of it.

Therefore, kernel development is an iterative process.

However, sometimes, the feedback can be a little overwhelming, or can look like too blunt. As the docs say, the community is remarking your work, not you as a person. I mean, that's what a review is about. If it is good, it is good. If it is bad, it is bad. That's it. Taking that advice and improving the patch is what we do.

The length of this process is variable. For minor fixes, it could be a few days. For more significant changes, it could take weeks or months. Sometimes, it could take years. Yeah, it is not an overstatement.

This process could also be affected by things like maintainer availability, workload, merge window, holidays, etc, apart from the quality and complexity of the patch itself. Remember, the maintainer has a lot on their plate. It is not just about seeing your patch. There are lots of patches to start with, then their office work, other kernel related work, family, etc. So, even if you craft a good patch, it is still very much possible to get unnoticed.

Understanding this part prevents you from scratching your head in frustration and doubting yourself. You can do everything right and yet get unnoticed.

Once a maintainer accepts our path, it shows in their tree and the subsystem's next tree. However, it doesn't end here. When the merge window opens, the maintainer sends these patches to Linus Torvalds. If he accepts them, they make their way to the mainline kernel. But even then, it is not the end. They are then tested thoroughly, and if any issues arise, they are sent back to the developer for fixing.

It is possible that your patch gets lost, but patchwork helps you with that. We can make a polite follow up after a week or two.

Feedback is the core of a patch review. It is possible that the feedback is negative enough that we have to change substantial parts of our change. This could be frustrating and saddening, and the docs specifically warn about it. It is important to focus on the problem itself, whatever change leads to a solution.

Don't be hesitant to ask questions.

---

Once the community is satisfied, the submission is considered good enough to be accepted, and it is accepted. Generally, the contributor's job ends here, but it's not always the case.

The kernel is huge, and it is possible that the solution creates a problem somewhere else in the kernel. This is called a regression. Although the development and submission process is rigorous enough to minimize these chances, they are never zero. When this happens, the contributor is notified about it.

# After Acceptance

# Comms

# Conclusion

As you can see, everything in the process follows a strict standard, which is expected to be well understood and followed by the contributor. A violation is not welcomed.

However, it is not all RED. The community is friendly and supportive. However, earning that is important. There is a difference between an accidental slip while juggling the process, versus a problem that could have been avoided with a little more diligence. One is understandable, the other isn't.

That's what those articles are for. That's why those articles are so long and detailed, so that they can inform you with everything that is expected by the community.

Often times, the root of all the frustration and agony is that we didn't go through the expected rules properly. That's what these articles basically stress upon.

It ensures that our time, energy and attention doesn't go wasted, and that starts by ensuring that we don't waste the community's time, energy and attention.
