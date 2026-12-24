---
title: "Navigating The Linux Kernel Contribution Process"
publishDate: "2026-12-21"
# updatedDate: "2026-M-D"
description: "A guide by a beginner for a beginner."
tags: [ linux ]
draft: true
---

# Premise

If you want to contribute into the Linux Kernel, you are generally recommended to read the articles on [*kernel.org*](https://www.kernel.org/doc/html/latest/). They document the entire process properly.

I am applying to the Linux Kernel Mentorship Program, so naturally I have gone through these documents. However, I had some troubles going through them.

These documents are authoritative and comprehensive. They inform a contributor with all the details they are supposed to know to set their expectations right before touching the kernel, which is why most of them are really long and detailed.

However, the sheer amount of detailing is also why I felt a little intimidated as a beginner. For context, there are a total of X articles that explain the contribution process.

Because I have gone through each of them myself, I know that they aren't random words put together. The kernel is in development for over 30 years now, with thousands of developers. Over these years, a lot has happened that has contributed to the current state of the contribution process. Each of these articles explain a part of the overall process.

If I understood the articles right, as a contributor, I am expected to read and internalize them properly so that I have the right expectations about the process. I believe this is the case because the articles repeatedly mention to understand these points properly in order to be not frustrated when things don't happen as expected.

I understand that not all of the articles are required to be understood as a prerequisite, but as a beginner, it is really hard for me to determine "what is a must" and "what could be deferred".

The articles mention that the community is flexible, that a mistake is not the end of the world. However, the phrasing some times is daunting enough to bury this message.

I understand that these articles are written for everyone, so they can be a bit overwhelming for beginners, and this is what I'd like to start my Linux Kernel contribution journey with. I want to simplify this process for myself and other beginners like me.

Everything here is derived from the articles in the official kernel documentation and my own experience of applying these to get my first patch accepted into the kernel. Everything I have said here is already mentioned there. My only contribution is a phrasing which is more suited for beginners.

Also, I am a beginner too, so it is possible that my understanding of the process is incomplete or incorrect at places, in which case I'd appreciate if you could point it out so that I can correct it.

***Please note that every step in this journey is equally important. There is no step where you have to pay extra attention as every single step demands it. As we will go through the process, this statement would be automatically proved.***

---

The process could be divided into three phases: "development", "submission" and "acceptance", where communication is the central piece.

Each of these phases are described quite well in the kernel docs, but I have observed that the process is quite mixed up.
  - To understand where we actually write code, we have to understand the types of trees.
  - To understand the types of trees, we have to understand the entire process at a high level.

> *Obviously, this is how I perceived it. Your understanding could be different and might be better than mine.*

Therefore, we will start with a high level overview of the process through the lens of types of trees. After this, we will dive into each phase separately.

# The Process At A Glance

Briefly, there are 4 kinds of trees, each with a designated purpose.
  1. The mainline tree (which is divided into several release cycles).
  2. The stable tree (which can be short term, or long-term support).
  3. The linux-next tree.
  4. The subsystem-specific trees, which are further divided into maintainer trees and subsystem next tree(s).

To understand them, we have to understand how an improvement is delivered and what happens once it is accepted.

---

The kernel is huge, so it is divided into several subsystems. Each subsystem is maintained by one or more maintainers with expertise in that subsystem. These maintainers have their own source tree, called **maintainer trees**.

Every improvement is associated with a particular subsystem. After submission, the relevant subsystem maintainers and other domain experts review it. If it has merit, it undergoes further scrutiny and is improvised through several iterations, before it is accepted by a maintainer who merges it into their tree.

When the time comes, the subsystem maintainers provide these improvements to Linus Torvalds, who merges them into the current mainline tree, the final iteration of which is then distributed as **stable trees**, which are managed by Greg KH and Sasha Levin.

This process ensures that each improvement is thoroughly tested and verified by domain experts, before it reaches the mainline kernel, as at this scale, Linus alone can not be an expert in everything.

Let's dive deeper into each of these trees.

## The Development Cycle

The Linux kernel uses a loosely time-based, rolling-release development model, where a new major kernel release happens every two or three months.

This two or three month period is called a ***development cycle***, which is divided into two phases.
  1. ***Merge Window***, where Linus Torvalds welcomes improvements from all the subsystem maintainers. Both bug fixes and new features are accepted. This lasts for about 2 weeks.
  2. ***Stabilization Period***, where the community works on fixing bugs and stabilizing the current mainline tree. New features aren't accepted here. This lasts for about 6-8 weeks, and each week, a release candidate (rc) is dropped.

The following example, taken from the kernel docs, demonstrates this development cycle.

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

---

**Stable trees** are bug-fix only, and new versions are released when substantial changes are accumulated.

**Long term releases** are stable releases selected for long-term maintenance to provide critical bug fixes for older kernel trees. Unlike the regular stable releases which are maintained for a few months, long-term releases are maintained for a few years.

So, the current mainline tree is marked by `major.minor-rcN`. This goes through weekly release candidates and finally becomes `major.minor`, which is a stable release. These stable releases undergo bug fixing and new stable versions are named as `major.minor.N`. Meanwhile, the kernel enters the next development cycle, for the next release.

## Managing Continuous Improvement

The mainline kernel stops taking new features after the merge window. That does not imply new submissions are not allowed. The question is, how we are supposed to manage this continuous influx of submissions alongside the development cycle! This is where the **next trees** come into the picture.

When an improvement is accepted by a subsystem maintainer, it goes into their tree. Every subsystem has at least one **next tree**, which is updated by its maintainers with all the improvements they have accepted. It is like a ***queue***.

The kernel is in constant development, so even though the improvement is technically accepted, it is not guaranteed to land in the mainline kernel, as it might introduce a problem somewhere else in the kernel. Such problems are called ***regressions***.

To mitigate them, various automatic bots and CI systems test the accepted changes regularly. This happens at two levels.
  1. The subsystem next tree. For example, `kvm/next`.
  2. The `linux-next` tree. It pulls accepted submissions from all the subsystem next trees and runs automated checks at the scale of the entire kernel.

By the time the merge window opens again, every improvement is tested enough and known regressions are resolved. Now the maintainers use their subsystem next trees to forward the accepted changes to Linus Torvalds.

Because they are thoroughly tested both by domain experts and automated systems, they are likely to be accepted, unless they introduce a regression or any other issue, in which case, the submission is sent back for further development.

Achieving this perfection is really hard, so exceptions exist. For example, some regressions are left unresolved in order to avoid the delay in the release cycle.

---

That is how the entire process is organized. Let's dive into the development phase.

# The Development Phase

It starts with a motivated individual who is determined to understand and improve a part of the Linux kernel.

The journey starts with identifying an area to improve. It could be a simple bug-fix, adding a missing feature, solving a performance issue, adding a new test or updating an existing test, etc.

The "area-to-improve" could be identified in a number of ways. For example:
  1. Using a Linux distribution and encountering a behavior which looks questionable. It is not guaranteed to provide an opportunity, but it is enough to kick start the process.
  2. Reading the source code and coming across a TODO/FIX comment. Again, it is not guaranteed to offer an opportunity, as the comment might be stale.
  3. Probing for a problem manually.
     > *I can't comment on this as I am a beginner too.*

  4. Using bug discovery platforms like Syzbot/Syzkaller, KernelCI, Bugzilla, Mailing Lists reports, etc. But using them is a race against time.

When an "area-to-improve" is identified, the next step is to verify if someone is already working on it. There are thousands of people, so the chances are good enough that someone is already working on it, especially the problems that are publicly reported.

If not, we are ready for the next step, which is to understand the thing we are looking to improve. It is possible to evaluate the idea ourselves by reading the source code, docs, mailing list discussions, etc. However, sometimes, it is complicated enough that we have to reach out to the community to get a better understanding of it.

Asking these questions helps in evaluating an idea.
  1. What is it exactly? A clear articulation.
  2. If it is a problem or a bug, how severe it is?
  3. If it is a problem or a bug, what systems are likely to be affected from it?
  4. If it is a problem or a bug, how the kernel is not addressing it right now?
  5. If it is a new feature, how the kernel currently lacks it? Is it even required?

The kernel docs itself recommend to discuss the thing we are trying to improve with the community, so that domain experts could give us relevant feedback. Remember, these people have lots of experience, and they can make our life easier with their feedback.
  1. It is possible that the thing we are trying to improve is not a problem at all.
  2. It is possible that our framing of the improvement is incorrect.
  3. It is possible that our viewpoint of the thing is unnecessarily complex.
  4. It is possible that our understanding of the thing is very shallow and the actual thing is very complex, thus a huge undertaking.
  5. It is possible that our vision of the solution is not aligned with the kernel's overall philosophy.

A discussion with the community ensures that everyone is investing their finite time, energy and attention on the right things.

If the idea is evaluated properly and found to have substantial merit, the next step is to work on it. It is usually about writing code, testing it, and repeating that process, until it is good enough to be considered `v1`.

Once we have the `v1`, we move on to the next phase.

# Engineering The Patch

Now we prepare our improvement to receive feedback from the community. We gather all the information that strengthens our suggested improvement. This includes
  1. A well researched argument.
  2. A reliable way to reproduce the problem.
  3. Statistics, benchmarks, logs, and anything to prove that the deficit is true.
  4. A proposed solution that is in line with the expected standards. It doesn't have to be the best, and the docs warn to not be too attached to your solution, as it is certain to be improved by the community's feedback.
  5. Test the solution and quantify the improvements the proposed solution makes, with logs and benchmarks.
  6. Provide tests to reproduce the claimed results.
  7. There must be zero warnings when the kernel is built.
  8. List all the potential gotchas that we have skipped or aren't sure about because it is not our domain expertise.

This is what we call a **patch**.

---

Creating a patch is probably an engineering challenge in itself, for a beginner, at least. There is an awful lot of rules to keep in mind while creating a patch. This can easily become a source of frustration, therefore, it is important to understand why these rules exist in the first place.

## The Why Behind The Rules

There are lots of people contributing to the kernel, so naturally the volume of both patches and normal discussions is HUGE. It is not unusual for our patch or message to get lost, and the docs are very clear about this. There are a lot of things that can affect this.

The maintainers and the people reviewing our patch are humans too. They have a day job, a family, hobbies, "me" time, etc. Kernel development is one such thing, where they have responsibilities beyond looking at the proposed improvements. There are lots of people contributing to the kernel, so the volume of conversations is huge. Inside that volume are general discussions and patches, which can be organized into lower and higher priorities.

Personal issues, health, holidays, merge window time, other managerial work, etc., further affect this. We can do everything right and still get unnoticed, and the docs are very clear about this. So, it is important for us to be not emotionally attached with the process. That is a recipe for unnecessary emotional turmoil.

Then how we are supposed to stand out? The only thing that is in our control is to follow the rules established by the community to the best of our ability and be ***responsibly persistent***.

Our submission should require minimum efforts for the community to open it. That's the first step. The patch should be structured as expected, and easy to understand. That's the second step. The rest is simply not in our control.

If a submission doesn't follow them, it only increases the likelihood of being dropped, even if it had real value. That's why it is important to understand this process, so that we can be a good participant in this community.

As discussed, perfection is hard to achieve, so we aim for the best.

---

There are lots of guidelines, and they are broadly organized into "coding style" and "patch submission". The lists are quite exhaustive, but could be easily organized into two broad categories.
  1. General guidelines that are applicable regardless of "beginner vs expert", or "simple vs complex".
  2. Guidelines specific to a particular thing, which are applicable only when that thing is involved, either actively or passively.

Understanding this categorization is really helpful to navigate this sea of rules.

## Rules For Code

We have discussed 8 points so far, and the culmination of these points is the code. In the end, it is the code that gets examined with the highest scrutiny, and it is the code that gets merged. Everything else just supports it. Therefore, its quality must be in line with the kernel's expected standard.

While there is a proper coding style, you are likely to come across files which are not in par with it. There is no clarity about that, but the docs advise us not to take these rules as mere advisory. Make sure to follow them to make everyone's life easier.

Technically, the code that is not in par with the coding style is also a thing we can improve, but these improvements, i.e. formatting changes, aren't welcome on their own. Bundling them with a substantial change is welcomed. Pure coding style fixes are generally not welcomed.

The coding style is not an ultimatum to be followed verbatim. We are certain to find ourselves in situations where following it only makes things worse. If there is a good reason to avoid a particular rule, go for it. But don't take it as an invitation to ignore the coding style. Try to follow as much as it is possible.

These rules are defined across two files and I recommend you to read them yourself, especially the second one. I am saying this because the second one has probably the most light-hearted tone. It is free from pretty words, but also not daunting at all. After all, it is written by Linus himself.

  1. [Getting the code right](https://www.kernel.org/doc/html/latest/process/4.Coding.html).
  2. [Linux kernel coding style](https://www.kernel.org/doc/html/latest/process/coding-style.html).

---

If you think it is overwhelming, it is only half of it. Let's look at the remaining half, and we will talk about this "overwhelm" after it is complete.

Once we have the code, we have to create the patch.

## Rules For Patch

A patch should be **simple**. It should be about one atomic thing. If the improvement is big enough, split it into a series of patches. Split the changes in a way it makes sense, not just randomly. As the docs mention, it is a problem of its own, and developers learn by doing it.

Each patch in a series must be self-contained, so that if a particular patch in the series is not favorable, it can be rejected without affecting others.

Every single patch in a series must build the kernel cleanly. It shouldn't be that the whole patch series is required to build the kernel successfully. If our patch series is interrupted in the middle, the kernel shouldn't be in a broken state.

## Making The Life Easier

As you can see, there are lots of rules, so it feels overwhelming. However, we can learn these rules progressively, and with time, they will become second nature.

The community is aware of this, and they have developed solutions to make this easier. There are many such tools. We will discuss the ones that are helpful while starting out.

1. The source tree has a `.clang-format` file, which contains these style rules. We can use this file with `git clang-format` to format our code.
2. The source tree has an `.editorconfig` file that tells an editor to use certain style rules, like tab size, indentation style, end of line, etc. Using them helps us to write code that is already in par with the coding style to some extent.

# Sending The First Patch and Beyond

While the tools appear to make the process slightly easier, they are not enough to remove the stress of crafting a good patch enough that we could actually hit the send button.

It is normal, especially for more complex patches, where perfection is even harder to achieve. For simple patches, it might not be a big issue, unless you are a first-timer, which we are.

The docs recommend us to send the patch, even when it is not technically complete. Gaining feedback and steering the work towards completion is completely acceptable, especially for complex improvements.

Therefore, it is recommended to post in-progress work as well. It is also recommended to link a git-tree so interested developers could catch up with your work at any time.

## Communication Medium

The communication happens over email. For patches, we normally use `git send-email` to send a patch directly from the terminal. For normal communication, we use the email client directly.

Why email and not something modern, like GitHub? Well, Linux is older than GitHub. By the time GitHub came into picture, the community had already established its workflows. But we can't say with surety.

All the communication is public as the emails are sent to certain mailing lists as well, to archive the communication for future reference. So, it is really important to **think** before writing.

There are various mailing lists, some are general, others are specific to a subsystem. For example:
  1. `linux-kernel@vger.kernel.org` is the general mailing list.
  2. `kvm@vger.kernel.org` is the KVM mailing list.

# After The First Patch

Improving the kernel is an iterative process. Coming on a solution is not enough; coming on a solution which is acceptable to the community is the challenge.

The improvement has to survive the scrutiny of a community filled with domain experts with years and decades of experience, along with automated systems engineered to ensure that additions made to the kernel are safe enough to be included.

The process of development and submission repeats until the community is satisfied with it. For minor fixes, it could be a few days. For more significant changes, it could take weeks or months. Sometimes, it could take years. Yeah, it is not an overstatement.

The feedback could be overwhelming, or can look like too blunt. As the docs say, the community is remarking your work, not you as a person. I mean, that's what a review is about. If it is good, it is good. If it is bad, it is bad. There is no sugar-coating. Taking that advice and improving the patch is what we do.

Don't be hesitant to ask questions. Remember, it is not just about your time, energy and attention. It is about every single person who is involved in the process, who chose to look at your patch. Respect their time, energy and attention, and get yours respected.

However, it is equally important to understand that many questions are already answered in the mailing list archives. Make sure we look at them and try to find an answer ourselves. Basically, always do the homework before asking a question.

As discussed previously, getting our patch noticed is well out of our control. We can do our share of work, rest is up to the community.

Understanding these things prevents us from scratching our head in frustration and doubting ourselves.

There is a platform, called patchwork, where all the patches sent to a mailing list appears. It is incredibly helpful for beginners to see the status of their patch. If a patch is lost, we can make a polite follow-up after a week or two, and it appears again.

---

Once a maintainer accepts our patch, it shows in their tree and the subsystem's next tree. However, as discussed, it doesn't end here. Automated systems test our patch aggressively. If it causes an issue, the contributor is notified to fix it, otherwise it is reverted.

If the patch survives, the maintainer sends it to Linus Torvalds during the next merge window. Bug fixes are accepted even if the merge window is closed. If no regression is found, they are likely to be accepted, and they make their way into the mainline kernel.

# Conclusion

As you can see, everything in the process follows a strict standard, which is expected to be well understood and followed by the contributor. A violation is not welcomed.

However, it is not all RED. The community is friendly and supportive. However, earning that is important. There is a difference between an accidental slip while juggling the process, versus a problem that could have been avoided with a little more diligence. One is understandable, the other isn't.

That's what those articles are for. That's why those articles are so long and detailed, so that they can inform us with everything that is expected by the community.

Often times, the root of all the frustration and agony is that we didn't go through the expected rules properly.

Remember that this is not an exhaustive guide. There is a lot more stuff, especially stuff that is relevant to a particular thing. Those are intentionally skipped. For example:
  1. [Submitting Devicetree (DT) binding patches](https://www.kernel.org/doc/html/latest/devicetree/bindings/submitting-patches.html).
  2. [Maintainers themselves have preference for their subsystem](https://www.kernel.org/doc/html/latest/process/maintainer-handbooks.html).
