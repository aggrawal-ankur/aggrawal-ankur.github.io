---
title: "What is /dev/kvm?"
publishDate: "2026-12-08"
# updatedDate: "2026-M-D"
description: "A first-principles exploration of what a file means to the Linux kernel, what /dev/kvm is, and how it opens access to the KVM driver."
tags: [ linux, linux-kvm]
draft: false
---

# Premise

A text about KVM is, kind of incomplete, if it doesn't mention `/dev/kvm`. Almost all elementary writings about KVM have `/dev/kvm` in them.

The articles that I have read on the internet define `/dev/kvm` as a "***character device file***" and immediately proceed to use it. The definition is useful only to the people who already understand what a character device file (or a file, in general) is, and I am not one of them.

For me, files are either "text" or "binary". From that standpoint, the definition of a file seems pretty clear. However, when I saw the types of files in Linux, I was surprised. It didn't take much before I realized that the loose definition I had of a file isn't enough.

I realized that I don't understand "***what a file means to the Linux kernel***", let alone knowing the three words that define `/dev/kvm`.

Moreover, invoking a bunch of `ioctl()s` is not very helpful, unless I understand the mystery behind those numbers.

Therefore, this writing is an attempt to understand files in Linux so that I can understand `/dev/kvm` and move deeper in my virtualization journey.

I prefer long writings, instead of a series of short articles. This is a significant time, energy and attention investment for a reader. Therefore, below are some notes for you so that you can evaluate if this writing is worth your valuable time, energy and attention.

# Notes For The Reader <!-- {collapsed} {no-read-time} -->

1. I have used the [*Linux v7.2.12*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/?h=v7.2.12) source tree as the reference for this exploration.

2. This writing explores various structures in the virtual file system (VFS). However, VFS is vast and this writing is not an exhaustive guide about it.

3. Many of the data structures that are relevant to this discussion have a lot of fields in them. Many fields, however, were observed to have no relevance in this pursuit. Therefore, they are omitted. The rest of the members follow the same ordering as in the original structure.

4. Exploring the source is an exhaustive task. So I expect the code to be in a certain formatting style. Therefore, I have formatted the structures to my liking.

5. Structures in the kernel are observed to have two kinds of comments. 1) A huge block of multi-line comment explaining each member before the structure is defined, and 2) comments tied to specific members in a struct. Some comments were useful, others were not. I have removed the comments entirely.

6. When it comes to pointers, I prefer the asterisk to be on the side of the type, instead of the variable name, but the kernel has the opposite. I have changed it to my liking wherever required.

7. Steps 3, 4 and 5 were taken to improve the signal. Formatting the source code and removing the comments doesn't change the implementation. The code is not altered by any means.

8. For all the struct definitions, links to the official [*git.kernel.org*](https://git.kernel.org/) web interface are provided to access the original definitions. All links are accessible to the best of my knowledge. However, a `502 Bad Gateway` error is observed sometimes and it gets resolved automatically on a refresh.

9. This is purely an investigative work. I have used the source code to build this understanding and it is possible that my interpretation of certain details is not how the kernel authors/maintainers perceive them. If my interpretation feels incorrect, I welcome your perspective and corrections.

10. While I call this an *exploration*, it is important to understand that it doesn't mirror how I understood it. I have gone astray multiple times. If I mentioned everything in its raw form, its meaning and worth would be questionable. Therefore, it has the exploratory nature but it is still guided by a version of me who has already achieved the objective. Also, it has gone through editorial work which, by design, removes some of the rawness.

---

As a reader myself, I absolutely hate when a text doesn't respect my time, energy and attention. While writing this, I have tried my best to follow the standards I expect from such a text. I have been honest when I understand something and when I don't.

The text has gone through multiple rounds of editorial work. As much as I have written new words, I have polished the existing ones on a daily basis. Every morning starts by polishing the work that already exists. The proof is in the `git` [history](https://github.com/aggrawal-ankur/aggrawal-ankur.github.io/commits/main/src/content/post/kvm/dev-kvm.md).

Still, it is a significant investment of your time, energy and attention. So I recommend you to evaluate thoroughly before committing to it. I have confidence in my work, but in the end, I am also a human, and can be wrong.

If you do commit to it, you won't be disappointed. However, if you do get disappointed, I owe it and I am committed to improve it.

# Where to start this exploration?

I am taught to explore the definition of a thing, followed by its types. However, that strategy didn't work here. The reason is the wide mismatch between what I think is a file and what it means to the Linux kernel.

I have explored some questions and eventually, I have come to the conclusion that "types of files in Linux" is the point where this exploration should start. Let's start.

# Types of Files in Linux

Briefly, there are seven types of files in Linux.

| Sr. | File Type | Description |
| --- | --------- | ----------- |
| 1 | Regular File | or an ordinary file, contains data and can be read from or written to. |
| | | They come in different types, like text files (human-readable data) and binary files (machine-readable data). |
| 2 | Directory File | or folders, are files that contain references to other files. |
| 3 | Link File | is a file that points to another file. They come in two types: *hard links* and *soft links*. |
| 4 | Character Device File | is the catch-all category for anything that isn't a block storage device |
| 5 | Block Device File | represents devices that transfer data in fixed-size blocks (e.g., hard drives, SSDs). |
| 6 | Pipe | is used for inter-process communication, streaming data from one process to another. |
| 7 | Socket | is used for data exchange between processes, locally or over a network. |

> *"Block devices", "Pipes", and "sockets" aren't relevant to this pursuit.*

If this list feels strange, it did its job. "*A file is more than just the bytes on disk*".

Let's articulate our existing understanding of files.

# Our Understanding of a File

The laptop market has two major OS options: "***MacOS***" and "***Windows***". Only a few vendors sell laptops with a Linux-based distribution out-of-the-box. But we can change the OS to a Linux-based distribution, like Debian, without changing the hardware. ***This is possible as the hardware and OS are separate entities.***

An operating system is made up of various components (called subsystems), each designed for a specific purpose. For example, the memory management subsystem handles RAM management, while the scheduler is responsible for scheduling processes.

The kernel provides only a single implementation for most of the components. For a few, it offers multiple options to choose from. Storage filesystems are one such component.

---

A raw SSD or HDD is just a giant array of numbered blocks. We can read/write them directly only if we can remember which blocks to operate on.

A "***storage filesystem***" is the component that tracks which blocks are free and which blocks are reserved, and organizes them into named files and directories (along with metadata like permissions and timestamps).

There are different approaches to this, which gives rise to different storage filesystems. For example, EXT4, XFS, BTRFS, NTFS, etc. Take a look at this [*Wikipedia*](https://en.wikipedia.org/wiki/Template:File_systems) page.

---

A laptop typically comes with an HDD or SSD. We can connect more storage hardware either externally using the USB or Thunderbolt ports, or internally if the motherboard has the required slots.

A storage device is one big array of blocks that can be divided logically into partitions, each of which can be used for a specific purpose. For example, Windows often reserves 110 GB or so for the OS. The rest can be organized into one or more partitions.

Each partition in a storage device is formatted with a storage filesystem, which decides how the blocks in that partition are organized.

Each class of storage hardware has a standard way of operating it. This communication channel is implemented as standalone software and the storage filesystems simply use it.

The software that implements these storage filesystems and the storage hardware communication layer is called a "***driver***".

Just like the software that knows how to communicate with storage hardware needs someone to drive it, i.e. a storage filesystem, that storage filesystem also needs someone to invoke it.

---

We have a variety of storage hardware and a variety of storage filesystems. If a component, let's say, a userspace application, wants to read/write a file, it has to determine a few things. Only then would it be able to read/write that file.
  1. The storage device the file is on.
  2. The partition containing the file.
  3. The storage filesystem the partition is formatted with.
  4. The metadata of that file in that storage filesystem to locate it on the disk.
  5. The drivers to perform the read/write operations.

An application that simply wants to interact with a file has no business with these details. It simply needs a function, called `read`, that reads a file for it. It is the OS kernel's headache to resolve the underlying details.

But isn't that what we do already? Exactly.

The Linux kernel has a component that hides all the details of communication from the caller and provides a unified accessibility layer. It is called ***The Virtual FileSystem (VFS)***.

To understand files, we have to understand this.

# Virtual FileSystem (VFS)

The VFS has certain constructs to enable this "unification". One of these is "function placeholders", which represent a general set of operations that are applicable on a file. These placeholders are filled by a driver.
> *What about the operations that don't fit in the general set? It is discussed later.*

Since storage devices are accessed via a storage filesystem, it is the storage filesystem driver that registers its functions with the VFS. That's how multiple implementations are hidden behind a unified interface.

These placeholders are defined as function pointers with the following syntax.
```c
return_type (*operation)(args);
```

Here, `operation` is a pointer to a function that takes `args` as arguments and returns a value of type `return_type`.

For example, the VFS has a placeholder for the read operation.
  - Each storage filesystem driver has a function that calls the appropriate storage hardware driver with the required information to read a file.
  - This function is registered under the `(*read)(...)` placeholder by that storage filesystem driver. Whenever `read` is called, the control eventually reaches this function.

Without the VFS, the caller has to figure out everything to read a file. With the VFS, it is shifted to the kernel. The caller simply specifies the operation and the kernel figures out how to perform it.

---

A "file" is effectively "a bunch of bytes" ***in case of storage devices***. Storage devices operate on blocks, so reading such a file is reading a set of blocks.

"***Does that mean, the storage device has decided "what a file is" and what "reading a file" is?***" It seems so.

"***Does that imply our current definition of files is dictated by storage devices?***" Well, what else do we consider a file, anyways!

"***Then replacing the storage hardware with something else should also change the definition of "file" and what "reading that file" is?***" It appears so.

From this perspective, a "***file***" is simply an abstract idea and something else defines its definition. Similarly, a "***filesystem***" is an abstraction to manage files.

---

In case of text/binary files, we have bytes that reside on a storage device. We have drivers that implement operations on these bytes, like read/write. We can have multiple such files on a single storage device.

If we consider the storage device a resource, then "bytes on the disk" is a particular entity with a set of operations defined on it.

There can be multiple such entities, and they can be registered under different filesystems.
  - This is particularly important for complex resources with a wide range of attributes. For example, a storage device can't work without "power", but the userspace has no business with "power management".
  - The ability to define different types of entities, each of which maps to a particular set of attributes, allows the driver to expose only the selected attributes of the resource.

The resource's driver can keep these entities private, or make them available to the rest of the system. If the driver decides to make an entity available to the rest of the system, it has to register it with a filesystem recognized by the VFS.

When a caller, let's say, a userspace application, requests an operation on an entity, the VFS looks up the entity's VFS record and invokes the function registered by the resource for that operation.

---

Therefore, the model becomes:

``` {no-read-time}
                                   Resource
                     __________________/|\___________________
                     |                  |                   |
Types                T1                T2                  T3
                  ___||____         ___||____           ___||____
                 /  |   |  \       /  |   |  \         /  |   |  \
                |   |   |   |     |   |   |   |       |   |   |   |
Entities        e1  e2  e3  e4    e1  e2  e3  e4      e1  e2  e3  e4
                |   |                 |   |
VFS Record      v1  v2                v3  v4
```

> *The entities that have a VFS record are available to the rest of the system through the VFS, while the entities that don't have a VFS record remain private to the kernel.*

Therefore, we have a resource whose software representation can be divided into one or more entities, each with a defined set of operations to access and modify them.

If the resource makes its entities accessible to the rest of the system, through the VFS, an entity's representation in the VFS is what a file is.

To open a file, we create a session with the entity's VFS representation.

---

Let's apply this definition to the file types listed in the aforementioned table.
> *Please note that it includes details which aren't explored yet. Don't worry about them.*

  1. When the resource is a storage hardware, the entity is "a bunch of bytes on the disk", with operations like `read`/`write`.
  2. When the resource is a filesystem's "name-to-inode" table, the entity is "a directory", with operations like `getdents`, `lookup`, and `unlink`.
  3. When the resource is a path string, the entity is "a symbolic link", with operations like `readlink` (resolving the target path).
  4. When the resource is a raw block-addressable hardware (like an SSD without a filesystem on top), the entity is "a block device", with operations like `read`/`write`, and `ioctl`.
  5. When the resource is a non-block hardware device, a capability in the CPU silicon, or a software construct, the entity is "a character device" (like `/dev/kvm` or `/dev/null`), with operations like `ioctl`, `mmap`, `read`/`write`.
  6. When the resource is the network stack, the entity is "a socket", with operations like `read`/`write`.
  7. When the resource is an in-memory kernel data structure, like a ring buffer, the entity is "a pipe" (used in IPC), with operations, like `read`/`write`.

In all the cases, the file is the VFS record of the entity.

---

***Therefore, the virtual filesystem is an accessibility layer connecting entities defined by different resources with callers via a unified interface. The VFS record representing these entities is what a "file" is.***

To summarize, what we perceive as a file has 3 components.
  1. A resource,
  2. an entity of this resource, and
  3. a VFS record of this entity.

That's how we get those weird "types of files".

---

As with every abstraction, there are tradeoffs.
  - **The "one-size-fits-all" overhead**. The constructs in the VFS are generic, so they naturally include a large number of fields, many of which might not be relevant to all entities. But the penalty has to be paid.
  - **"Interface Mismatch"**. The VFS defines a set of function placeholders for file operations. They are usually the ones that are common to all kinds of files. When a resource has to define operations that don't fit in them, it has to use an `ioctl`, which has its own disadvantages that are discussed later.

It's time to explore the constructs in the VFS that implement these ideas, after which, we will explore the resource, in depth.

# VFS Constructs

The structures that implement this design don't exist in isolation. Their shape is influenced by one another, which naturally creates a circular dependency and makes them hard to understand. I have marked such fields and they are explored later. So don't worry about them.

## An Entity's VFS Representation

***An inode (index node) is an entity's representation under a filesystem in the VFS. It contains everything the OS needs to know about the entity, except its name.***
> *Why an inode doesn't have a name is discussed later.*

Since entities are registered with a filesystem, inodes are local to a filesystem as well. As a result, the same inode number can exist in multiple filesystems.

An inode is a reference-counted object. As long as there is a reference to it, it will exist. The moment it drops to 0, and there is no session actively referring it, it is released.
  - If the inode is for a regular or directory file, the associated entity is deleted too.
  - If the inode is for a symbolic link, only the inode and the associated path string are released. The file it points to remains unaffected.
  - For device files, only the inode is released. The device representation remains unaffected.
  - Pipes and sockets work differently and aren't relevant here.

> *All the unknown terms are discussed in appropriate sections later.*

---

**Note: Only 15/56 members are relevant to us. The complete struct can be accessed at [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n762).**
```c {no-read-time}
struct inode {
  umode_t i_mode;

  kuid_t  i_uid;
  kgid_t  i_gid;

  u64     i_ino;

  union {
    const unsigned int i_nlink;
    unsigned int     __i_nlink;
  };

  dev_t  i_rdev;
  loff_t i_size;

  time64_t i_atime_sec;
  time64_t i_mtime_sec;
  time64_t i_ctime_sec;

  u32	i_atime_nsec;
  u32	i_mtime_nsec;
  u32	i_ctime_nsec;

  union {
    const struct file_operations *i_fop;
    void (*free_inode)(struct inode*);
  };

  union {
    struct pipe_inode_info	*i_pipe;
    struct cdev  *i_cdev;
    char         *i_link;
    unsigned      i_dir_seq;
  };
};
```

Below is a description of each field.

| Field | Description |
| :---- | :---------- |
| `i_mode`  | Bitmask encoding the file type (e.g. `S_IFREG` for regular files) and file access permissions (e.g. `0660`). |
| `i_uid`   | User ID of the file owner. |
| `i_gid`   | Group ID of the file. |
| `i_ino`   | A 64-bit unique identifier (inode number) for this inode in its filesystem. |
| `i_nlink` | Number of references (hard links) pointing to this inode. *Discussed later.* |
| `i_rdev`  | Device number. Only meaningful for character and block device files. *Discussed in the devices section later.* |
| `i_size`  | File size in bytes. For regular files, indicates content length; for device nodes like `/dev/kvm`, it is 0. |
| `i_atime_sec`, `i_atime_nsec` | Timestamp of the last file access (seconds and nanoseconds). |
| `i_mtime_sec`, `i_mtime_nsec` | Timestamp of the last file content modification (seconds and nanoseconds). |
| `i_ctime_sec`, `i_ctime_nsec` | Timestamp of the last inode status/metadata change (seconds and nanoseconds). |
| `i_fop` | *Discussed in the devices section later.* |
| `i_cdev`<br>in the last union | *Discussed in the devices section later.* |
| `i_link`<br>in the last union | Pointer to the target path string when the inode represents a symbolic link. *Discussed shortly.* |


For files stored on storage hardware, the storage filesystem needs to manage some metadata about their "bytes", like the actual physical blocks that hold them on the disk. It is stored in a storage-filesystem-specific structure, which is also called an inode, specifically, an "***on-disk inode***".

The layout of the VFS inode is generic. It contains fields which aren't relevant to storage filesystems. If it is used as an on-disk inode, it would waste a lot of bytes. Moreover, different storage filesystems do it differently, that's why on-disk inodes exist.

On-disk inodes are read from the disk and VFS inodes are generated from them on-demand.

> *This exploration has no business with on-disk inodes, so throughout this discussion, we will use the term 'inode' to represent a VFS inode.*

## An Open Session

An inode only maintains the permanent record of an entity in the VFS. To communicate with the entity, a session with its inode needs to be created.

***A `struct file` object represents an active, open session with an inode. It contains the per-session state needed to interact with the entity.***

**Note: Only 6/19 members are relevant to us. The complete structure can be accessed at [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n1255).**

```c {no-read-time}
struct file {
  const struct file_operations *f_op;

  void          *private_data;
  struct inode  *f_inode;
  unsigned int   f_flags;

  loff_t      f_pos;
  file_ref_t  f_ref;
};
```

Below is a description of each field.

| Field | Description |
| :---- | :---------- |
| `f_op`   | A pointer to the file operations table for the entity is cached here.<br>**Make sure not to confuse it with an inode's `i_fop`.** |
| `private_data` | A generic pointer used by drivers to attach per-session state. *Discussed in the devices section later.* |
| `f_inode` | Pointer to the underlying inode. |
| `f_flags` | Flags passed while creating a session with an inode. For example, `O_RDWR`. |
| `f_pos`   | Current byte offset in the file. Relevant to regular files, directories and block devices. Irrelevant to non-seekable files like `/dev/kvm`. |
| `f_ref`   | A `struct file` instance can be shared across processes via `fork()`, or file descriptors can be copied using `dup()` or `dup2()`, in which case, they point to the same `struct file` instance and this field **counts those references**.<br>The `struct file` instance and the per-session state are released only when `f_ref` drops to 0. |


"***Throughout this text, we will use the term "file" to represent what we perceive as a file.***"

## Directory Files

The data blocks of a regular file consist of bytes, be it text or binary. The data blocks of a directory file contain an array of records mapping human-readable strings to inode numbers.

Reading these directory files from disk every time we navigate a path would be very slow. Therefore, the kernel caches each entry present in a directory file in RAM using `struct dentry`.

## An Entry In A Directory File

An entry in a directory file is represented by `struct dentry`, which stands for "directory entry". Just like inodes, they are also local to a filesystem.

**Note: Only 5/16 members are relevant to us. The complete structure can be accessed at [*root/include/linux/dcache.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/dcache.h?h=v7.2.12#n93).**

```c {no-read-time}
struct dentry {
  struct dentry *d_parent;

  union {
    struct qstr     __d_name;
    const struct qstr d_name;
  };

  struct inode *d_inode;
  union  shortname_store d_shortname;

  struct hlist_head d_children;
};
```

Below is a description of each field.

| Field | Description |
| :---- | :---------- |
| `d_parent` | Pointer to the parent directory's dentry. |
| | For the root directory `/`, it points to itself. |
| | For `file` in `/path/to/a/file`, it points to the dentry of `a`. |
| `d_name`   | A pointer to the filename component of a directory entry. |
| | In `/path/to/a/file`, the `d_name` for the dentry representing `file` would be `"file"`; for `to`, it will be `"to"`. |
| `d_inode`  | Pointer to the associated `struct inode`. |
| `d_shortname` | An inline character buffer union. |
| | If the filename is short enough (like `"kvm"`), the string is stored inside this field to avoid a second heap allocation. Otherwise, it is allocated on heap. `d_name` points to whichever is used. |
| `d_children` | Head of the linked list containing all child dentries for a particular directory file. |
| | Meaningful only if this dentry is for a directory file. For a leaf node, like `"kvm"` in `/dev/kvm`, this list is empty. |


You may have noticed that the function of `d_children` is that of a pointer, but it is defined like a structure. It is defined in [*root/include/linux/types.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/types.h?h=v7.2.12#n208).
```c {no-read-time}
struct hlist_node {
  struct hlist_node *next, **pprev;
};

struct hlist_head {
  struct hlist_node *first;
};
```

So, it is a pointer. But why this indirection?
> *It's not relevant, so I skipped it.*

## Why an inode lacks a filename?

A filename can be classified as metadata, so it should go into inode. However, that's not the case.

*I have found two points that I can understand and reason about. However, there can be more as well. Plus, I can't guarantee historical accuracy here. So I'd love to know more about it.*

### 1. Fixed Size Inodes

The concept of inodes dates back to circa 1969, the creation of the first version of the UNIX operating system.

Systems these days have generous resources, be it memory or processing, which was not used to be the case historically, at least in the 50s, 60, or 70s, when these concepts were designed. Therefore, the design had to be efficient.

A filename isn't fixed. It could be renamed to shorter or longer lengths. Since memory was a scarce resource back then, keeping the filename separate from the rest of the metadata keeps the size of an inode fixed and makes on-disk lookup an `O(1)` operation.
```c
byte_off = inode_table_base + (inode_number-1) * sizeof(on_disk_inode);
```
> *Valid inodes start at 1, that's why the formula subtracts 1 to adjust the math.*

### 2. Multiple Names (Link Files)

A directory file maps human-readable names to inodes. Is it possible to map more than one name to an inode? That's the idea behind "***link files***".

***A link file is a mechanism to create an alternate reference to an existing file without copying its contents.***

There are two kinds of links: "***hard links***" and "***soft links***". Soft links are also called symbolic links or symlinks, in short.
  - Mapping a human-readable name to an inode is what creating a hard link is.
  - Mapping a human-readable name to a path is what creating a soft link is.

---

Link files are conceptually comparable to shallow copy in programming. For example, updating `*y` in the snippet below updates `x` too, as both of them point to the same entity.
```c {no-read-time}
#include <stdio.h>

int main(void){
  int  x = 4;
  int* y = &x;
  printf("x: %d\n", x);
  printf("y: %d\n", *y);

  *y = 8;
  printf("x: %d\n", x);
  printf("y: %d\n", *y);
}
```

The `i_nlink` field in an inode stores the count of hard links to it.
  - Creating a hard link adds a reference to an inode. As long as there is at least one hard link, the inode will continue to exist.
  - Deleting a hard link means decrementing `i_nlink`, just like creating one is incrementing it.
  - When `i_nlink` drops to 0, and there is no active session pointing to it, the inode is released.

Soft links, on the other hand, are mapped to a path. But how is it possible, as a dentry maps a name to an inode?

A hard link only creates a new dentry, but a soft link creates an inode as well. The name of the soft link maps to this new inode. Its `i_mode` has the `S_IFLNK` bit set and `i_link` (the last union) stores the path to the target file.

---

"***But why would we want to create multiple names for the same inode?***"
  - Suppose a file's permanent location is A, but we need to access it from location B as well **without copying its content**.
  - All we have to do is to create a hard link to the file's inode at location B. Now, both A and B point to the same inode.

The genius of soft links is used in version switching. It's like creating a permalink for a resource whose destination is not fixed by design.

## Organizing Open Sessions

In userspace, a file is generally opened by calling `open()` or similar functions. That happens inside a process. Therefore, the kernel organizes the open sessions on a per-process basis using `struct files_struct`.

The open file sessions are organized using an array of pointers to `struct file` objects. When a new session is created, a pointer to its `struct file` is cached in this array and the corresponding array index is returned to the caller in the userspace. This index is what we call "***a file descriptor***". It is an opaque process-local integer, so it doesn't reveal internal kernel state.

Technically, there is a limit on how many sessions a process can create. It is called `RLIMIT_NOFILE`. That means, we can allocate the pointer array in one go. However, a process rarely opens more than a few sessions simultaneously, which means, most of the capacity will sit idle, thus wasted.

Therefore, the kernel allocates a limited set of slots during the first heap allocation, i.e. the allocation of `files_struct`. It is reallocated only when the existing slots are exhausted.

---

In practice, we need more than just the array of pointers to manage these "open sessions". For example:
  - We need to know which indices are valid in the array.
  - A process could be multi-threaded, which means all the threads will share the same `struct files_struct`. Therefore, concurrent access must be ensured to avoid race conditions.

Below is the implementation of `files_struct`.

**Note: Only 6/11 members are relevant to us. The complete struct can be accessed at [*root/include/linux/fdtable.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fdtable.h?h=v7.2.12#n24).**

```c
#define BITS_PER_LONG   64   /* root/include/asm-generic/bitsperlong.h */

#define NR_OPEN_DEFAULT BITS_PER_LONG

struct files_struct {
  atomic_t count;

  struct fdtable __rcu *fdt;
  struct fdtable fdtab;

  unsigned int next_fd;

  unsigned long open_fds_init[1];
  struct file __rcu * fd_array[NR_OPEN_DEFAULT];
};
```
> *`__rcu` is not relevant here.*

Just like many other structures in the kernel, `files_struct` is also reference-counted, where `count` refers to the number of threads sharing this structure.

POSIX requires that `open()` must always return the lowest unused integer. `next_fd` caches the lowest integer below which the kernel thinks no free slot is available.

---

The initial array of pointers to `struct file` objects is called `fd_array[64]`. It is a pool of 64 file descriptors.

Similarly, `open_fds_init[1]` is the initial 64-bit bitmap that tracks which indices in the `fd_array` are currently valid. It is declared as a singleton array, which looks odd, but with array decay, it effectively becomes an `unsigned long*` variable, which means, we don't have to use `&` to get its address.

When the fd array and bitmap are reallocated, there must be pointers in `files_struct` that are updated to point to them instead. `struct fdtable` provides these pointers.

**Note: Only 3/6 members are relevant to us. The complete struct can be accessed at [*root/include/linux/fdtable.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fdtable.h?h=v7.2.12#n24).**
```c
struct fdtable {
  unsigned int   max_fds;
  struct file  __rcu **fd;
  unsigned long *open_fds;
};
```

Initially, `fd` and `open_fds` point to the initial objects, i.e. `fd_array[64]` and `open_fds_init[1]`, respectively. When the initial objects are exhausted, and new objects are allocated, they are updated to point to them instead.

However, just like the initial objects can be exhausted, so can the reallocated ones, in which case, we have to repeat the process. We can do this as long as `RLIMIT_NOFILE` is not exhausted.

---

As stated previously, all the threads in a multi-threaded process share the same `files_struct`. That means, it must support concurrent access.

Suppose there are 5 threads accessing a `files_struct` instance. One of the threads finally exhausted the existing slots, so new slots are allocated.

At this very moment, the other 4 threads are still using the existing records. We have to update two pointers, i.e. `fdtable.fd` and `fdtable.open_fds`, which is not an atomic operation. Between the first and second update, nothing is stopping the other threads from accessing the records, which will lead to a mismatch.

The kernel solves this by allocating a new `fdtable` every time the fd array and bitmap are reallocated. The new `fdtable` points to the reallocated objects and the `fdt` pointer in `files_struct` is updated to point to the new `fdtable` in an atomic operation. Every thread accesses the reallocated objects now.

Once no thread is reading the old records, the kernel frees them. The inlined ones, i.e. `fd_array` and `open_fds_init`, simply sit idle, until the `files_struct` itself is freed.
> *How the kernel identifies if a thread is still using the old fdtable is not relevant to us.*

---

Let's explore how the VFS defines the operations table.

## Operations on Entities

We know that a resource's driver defines different types of entities and the operations that are applicable on them. The driver has to register these operations with the VFS.

In this section, we will discuss how these functions are registered and how they are eventually invoked.

The design discussed here is not exclusive to a resource only. It is a general pattern used globally in the Linux kernel. Even inodes use them.

---

If you are aware of object oriented programming, you would know that there is a class, which has some members and methods. When an object is created, it has all those members and methods.

That's the thing we have to implement. In short, we need `object.method(args)` like semantics in C.
> *I am sure many of you already understand this, in which case, you can skip this part and jump to the conclusion of this heading.*

Let's implement this ourselves.

Suppose we have the following struct and methods.
```c
struct BankAccount {
  uint8_t type;
  int balance;
};

void acc_deposit(struct BankAccount*, unsigned int){ /* body */ }
void acc_withdraw(struct BankAccount*, unsigned int){ /* body */ }
```

We can simply call the functions to perform a deposit/withdraw.

Since C doesn't allow functions inside structures, we can declare function pointers and point them to the actual functions.
```c
struct BankAccount {
  uint8_t type;
  int balance;

  void (*deposit)(struct BankAccount*, unsigned int);
  void (*withdraw)(struct BankAccount*, unsigned int);
};

struct BankAccount myAcc = {
  .deposit  = &acc_deposit,
  .withdraw = &acc_withdraw,
};

myAcc.deposit(&myAcc, 1000);
myAcc.withdraw(&myAcc, 200);
```

That's how we get `object.method(args)` like semantics in C.

Right now, we have two function pointers, so 16 bytes per-instance. How about 20 function pointers and 1000 instances? `(20*8)*1000` is `160,000` bytes, or ~156 KiB. The memory required is growing linearly with number of instances.

Because the functions are defined once, their addresses are fixed. How about combining these function pointers into one structure and initializing one instance of it on static storage? `struct BankAccount` has to carry only one pointer, regardless of how many functions are there. The overhead per-instance is constant now.

```c
struct BankAccount;
struct BankAccountOps;

struct BankAccount {
  uint8_t type;
  unsigned int balance;
  const struct BankAccountOps* acc_ops;
};

struct BankAccountOps {
  void (*deposit)(struct BankAccount*, unsigned int);
  void (*withdraw)(struct BankAccount*, unsigned int);
};

void acc_deposit(struct BankAccount*, unsigned int){ /* body */ }
void acc_withdraw(struct BankAccount*, unsigned int){ /* body */ }

static const struct BankAccountOps ops_struct = {
  .deposit  = &acc_deposit,
  .withdraw = &acc_withdraw,
};

void init_account(struct BankAccount* acc_ref){
  acc_ref->acc_ops = &ops_struct;
}
```

Using `const` ensures that the table goes in `.rodata` and becomes immutable at runtime.

> *If you want to see the complete implementation, check out this [GitHub Gist](https://gist.github.com/aggrawal-ankur/4a6265ba09a93bc78b4eb9c99171a23c). It is runnable.*

---

The VFS provides several `operations` templates. Our focus needs to be on `struct file_operations`.

A resource creates one instance for each type of entity it wants to expose and populates the relevant function pointers; the rest are automatically `NULL`, as it is initialized on static storage.

A pointer to this table is provided to the `struct file` instance, so that the driver can be invoked without any extra overhead.

Let's see how a userspace call resolves to the actual function in the driver. This is the last detail, before we start exploring the resource side.

## The SYSCALL Indirection

Starting from line 1761 in [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n1761), there are some function declarations with the `vfs_*` prefix. As we go down, we can find `vfs_read` on line 2076.

`vfs_read` is implemented in [*root/fs/read_write.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/read_write.c?h=v7.2.12#n554). I want you to skim through this file starting from line 483 up until 583. We can notice four functions with `read` in them, i.e. `new_sync_read`, `__kernel_read`, `kernel_read`, and `vfs_read`. `ksys_read` is on line 705.

Scroll down to line 723 and we can see a `SYSCALL_DEFINEx` macro.
```c
SYSCALL_DEFINE3(read, unsigned int, fd, char __user *, buf, size_t, count)
{
	return ksys_read(fd, buf, count);
}
```

`SYSCALL_DEFINEx` is a macro that defines a syscall. Since a syscall can take 0-6 arguments, there are 7 versions of this macro where `x` refers to the number of arguments. This is the syntax:
```c
SYSCALL_DEFINEx(
  syscall_name,
  arg1_type, arg1_name,
  arg2_type, arg2_name,
  ...
  argX_type, argX_name
)
```

The userspace `read()` invocation, after the syscall transition, calls `ksys_read()`, which calls `vfs_read()`, which calls the function referred to by `file->f_op->read()` or invokes `new_sync_read()`, both of which resolve to the driver-specific implementation.

---

That's all we need to know about the Virtual FileSystem. It is definitely a fraction of it, but enough for us.

It's time to explore the resource that creates these entities and operations tables.

# The Resource Behind a File

The resource can be broadly classified into three categories: '***physical***', '***silicon***', and '***virtual***'.

  1. Storage hardware, or a keyboard-mouse pair, is a physical resource.
  2. A capability in the CPU Silicon, like VMX in x86 processors, is a silicon resource.
  3. A software construct running entirely in the kernel space is a virtual or pseudo resource.

As discussed, a resource's software representation can be divided into one or more entities, each with a defined set of operations, by its driver.

From the perspective of the kernel, an entity along with its representation in the device model is what a "***device***" is, and that device's representation in the VFS is what a "***device file***" is.

For example, I have a wireless mouse attached to this system. It's a single resource, but its representation is divided across two "devices".

```bash {no-read-time}
→ ls -la /dev/input/by-id/*mouse*
lrwxrwxrwx 1 root root 9 Dec  5 07:43 /dev/input/by-id/usb-MOSART_Semi._2.4G_RF_Keyboard___Mouse-if01-event-mouse -> ../event7
lrwxrwxrwx 1 root root 9 Dec  5 07:43 /dev/input/by-id/usb-MOSART_Semi._2.4G_RF_Keyboard___Mouse-if01-mouse -> ../mouse2

→ readlink -f /sys/class/input/event7/device /sys/class/input/mouse2/device
/sys/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.1/0003:3938:1032.0003/input/input9
/sys/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.1/0003:3938:1032.0003/input/input9
```

The VMX capabilities, on the other hand, are represented by a single entity struct, called `struct miscdevice`, that's why there is only one device file for them, i.e. `/dev/kvm`.

---

Every entity struct gets a representation in the device model. It is called `struct device`.

**Note: Only 3/46 members are relevant to us. The complete struct can be accessed at [*root/include/linux/device.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/device.h?h=v7.2.12#n702).**
```c
struct device {
  void   *driver_data;
  dev_t   devt;
  void  (*release)(struct device *dev);
};
```

Below is a description of these fields.

| Field | Description |
| ----- | ----------- |
| `driver_data` | Pointer to the private scratchpad for the driver bound to this device. |
| `devt`  | The device number (Major and Minor numbers). Discussed later. |
| `(*release)` | Destructor callback executed when the device's reference count drops to zero. |


If you look at the full definition of `struct device`, you will notice that most of the fields are related to IOMMU, DMA, power management and bus, which are primarily relevant to physical resources. A resource that is entirely software-defined has no business with them, but it is the tax you have to pay to be exposed as a device.

*Throughout this text, we will use the term "device" to represent the entity struct and its `struct device` together.*

---

That's how a resource is represented in software. The next step is to expose it to the userspace.

# Exposing a Device to the Userspace

To expose a device to the userspace via VFS, the driver has to create a VFS record for it. Since inodes/dentries are local to a filesystem, we need a filesystem designed for devices files.

`devtmpfs` is a pseudo (RAM-only) filesystem, designed to manage the VFS specific state for a device. It is mounted at the `/dev` directory.
> *We don't need to understand what mounting a filesystem means.*
> 
> *Just remember that the inodes and dentries associated with all the entities exposed to the userspace are present in the `/dev` directory file.*

The kernel provides two ways to create the inode/dentry for a device.

  1. Load the driver, create the devices, inodes and dentries.
  2. Create only the inode/dentry and defer the rest until the first session is opened with the inode.

Let's understand them.

## The Design

When a driver is built into the kernel binary, it already exists in memory. When a driver is compiled as a kernel module (`.ko`), it rests on the storage hardware and is loaded on-demand.

At boot time, physical and silicon resources are detected, the relevant drivers are invoked and the associated devices, inodes and dentries are created.

Pseudo resources can't be detected, so the kernel has a static list of built-in drivers, called `initcall`. It is used to load the drivers for pseudo resources and create their devices, inodes and dentries at boot time.

In either case, the inode is not linked with the device until the first session is opened.

The kernel also has a statically compiled list of kernel modules, called `modules.devname`. It creates the inodes/dentries for the devices corresponding to them at boot time. Later, we can open the device file and the driver will be loaded on-demand.

---

When the system is running and a physical resource is detected whose driver is not in memory, the kernel checks its list of compiled kernel modules, and loads it if it is present.

A software-defined resource can't be physically plugged into the system. The kernel provides two utilities that trigger the above-mentioned methods while the system is already running.
> *However, these mechanisms can be used for other kinds of resources as well.*

`modprobe` is for method-1 and `mknod` is for method-2. Both of them require root privileges.

The boot process already has root privileges. If we create the device files using `mknod` at boot time for devices that don't exist yet, then, later on, we only have to open the device file and the driver is loaded on-demand. No root privileges are required to do that.

That's what plugging a device truly is, right? Plugging a mouse should not require root privileges.

For a programmer writing custom drivers, they might not offer much of a difference at runtime, as they have root privileges. But they can add their driver in `modules.devname` using `depmod` and get the same results.

`mknod` at boot time offers a truly pluggable pseudo resource experience, while telling the system to specifically load a driver (`modprobe`) isn't.

However, there are a few question marks.

---

In the first method,
  - why the inode to device connection is deferred?
  - how will the kernel locate the associated device later?

In the second method,
  - how will the kernel locate the driver?
  - does the driver create only the device associated with this inode, or all the devices it is programmed to create? how the device associated with this inode will be located?

The first question is weird, very weird. I have tried, but I simply can not find an explanation. But I am sure the right kind of people would probably know it, and I invite them to guide me.

For the rest of the questions, there is only one answer that is basically the entire implementation of this design.

## The Implementation

We need two tokens, one to identify the driver and the other to identify a particular device created by it.
  - When the inode is created after the device (method-1), basically any unique token can be used, as the inode is simply given that token.
  - However, when the inode is generated first (method-2), the token has to be fixed, otherwise, we won't be able to find the associated driver and device.

We need a registry of devices exposed via the VFS. We traverse this registry to find the device with the matching token. If there is none, the device doesn't exist yet, and we have to load the driver.

  - The kernel maintains a static table, called `/lib/modules/$(uname -r)/modules.alias`, which is generated by `depmod`. It maps driver names with static identities, like the vendor/product IDs in physical resources, or the tokens that we are discussing here.
  - This table is used to locate the driver associated with the token, and the driver is loaded.

We can only attempt to load a driver. It is not guaranteed to succeed. After this attempt, the registry is searched again.
  - If the driver was found, loaded and executed successfully, we are sure to find the device we need.
  - Otherwise, the failure is reported.

If the device is found, we return a pointer to it. But how the registry will point to the device when there are different entity structures?

  - A `void*` can not be used because it lacks type information, which is required to extract the `file_operations` table pointer.
  - We need a typed pointer that is common across all the entity structures.

We can create a structure that organizes information relevant to the VFS, like the token pair and the operations table reference. Every entity struct exposed through the VFS will embed this structure, and the registry will point to it.

  - The VFS gets access only to the fields it needs.
  - The registry gets a typed pointer to the entity.
  - The driver can use `offsetof()` to obtain the pointer to the entity struct.

---

That's how the Linux kernel implements it. Let's formalize the terminology.

## The Details

### Token

The token is called "***device number***". It is a 32-bit unsigned integer (`dev_t`), split into two parts, called "***major***" and "***minor***" numbers.

The lower 20 bits are used for the minor number, while the upper 12 bits are used for the major number. This gives us 4096 major numbers and over a million minor numbers per major number (`1,048,576`, to be exact).
> *Although character devices cap this at 512, discussed later.*

Device number 0 is unused. For inodes associated with non-device files, `i_rdev` is 0 to indicate that it is not a device file.

It is computed as: `(major << 20) | minor`.

### The Registry

There are two registries and each device is classified into one of them before it is exposed via the VFS.
  1. Block Devices
  2. Character Devices

The underlying structure that implements this registry is a `struct kobj_map` instance. Historically, both the classifications have used it. But in 2020, block devices have switched to `xarray`. This is the exact commit [*e418de3a*](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=e418de3abcda8b102f737919e830024d1455938f).

---

The block device classification is used for devices that handle data in terms of blocks. For example, storage hardware. However, the storage hardware isn't entirely a block device from the perspective of the kernel.

The part that reads/writes data in the blocks exposed by the hardware is exposed as a block device, while the rest of the attributes are exposed as character devices. Take this, for example.

```bash {no-read-time}
→ ls -l /dev/nvme0 /dev/nvme0n1
crw------- 1 root root 245, 0 Dec  7 16:23 /dev/nvme0
brw-rw---- 1 root disk 259, 0 Dec  7 16:23 /dev/nvme0n1
```

Therefore, block devices have a very niche use case.

Character devices, on the other hand, are best understood as a "***catch-all category***". If a device needs to be exposed, and it is not a block device, it is simply classified as a character device. Here is the proof.

```bash {no-read-time}
$ echo "Character devices: $(find /dev -type c 2>/dev/null | wc -l)"
$ echo "Block devices:     $(find /dev -type b 2>/dev/null | wc -l)"

Character devices: 198
Block devices:     6
```
> *Most of the device nodes on my system are character files.*

I don't know why they are called "character devices", but I'd love to know.

Since `/dev/kvm` is a character device, that's what we will explore.

# Character Devices

The character device registry (`char_dev`) and all the operations on it are defined in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12).

There are two ways in which a driver can request a major number.
  1. Ask a specific major number and allocation is denied if it is not available.
  2. Just ask one and let the token allocator find one dynamically.

While the major number can be dynamic, the minor number isn't. The driver has to compulsorily specify the lower bound minor number and the count of minor numbers. The final range becomes:
```
[baseminor, baseminor + count - 1]
```

Therefore, a driver can claim 
  1. a single major and minor number.
  2. a set of contiguous minor numbers corresponding to a major number.
  3. all the minor numbers corresponding to a major number, effectively claiming the whole major number.

Also, the driver can repeat all of the above any number of times.

## Registry of Range Reservations

A successful reservation is represented by a `struct char_device_struct` instance. These structures are further organized into linked lists, which are managed using an array of pointers to them.

**Note: Only 4/6 members are relevant to us. The complete struct can be accessed at [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n34).**

```c
#define CHRDEV_MAJOR_HASH_SIZE 255

static struct char_device_struct {
  struct char_device_struct *next;
  unsigned int major;
  unsigned int baseminor;
  int minorct;
}* chrdevs[CHRDEV_MAJOR_HASH_SIZE];
```

| Field | Description |
| ----- | ----------- |
| `next`  | Pointer to the next `struct char_device_struct` in a linked list. |
| `major` | The major number. |
| `baseminor` | The lower bound minor number. |
| `minorct`   | The count of minor numbers. |


A formula is used to organize the 4096 major numbers into 255 linked lists.
```c
idx = (major % CHRDEV_MAJOR_HASH_SIZE)
```

  - All the reservations for major 10 are added into `chrdevs[10]`, as `(10 % 255) is 10`.
  - All the reservations for major 265 are also added into `chrdevs[10]`, as `(265 % 255) is 10`.

---

*A `char_device_struct` is only a record of a range reservation. How is that range used, or whether it is used at all, is not any of its business. It lives until the driver is unloaded, or the driver itself releases it.*

## The Anchor Struct

The device number (`dev_t`) and the `file_operations` table reference are packed into a `struct cdev` instance.

**Note: Only 4/6 members are relevant to us. The complete struct can be accessed at [*root/include/linux/cdev.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/cdev.h?h=v7.2.12).**

```c {no-read-time}
struct cdev {
  struct kobject kobj;
  const struct file_operations *ops;

  dev_t dev;
  unsigned int count;
} __randomize_layout;
```

Below is a description of the relevant fields.

| Field   | Description |
| -----   | ----------- |
| `kobj`  | Used in reference counting. |
| `ops`   | The driver's function pointer table for the entity. |
| `dev`   | The device number. |
| `count` | The number of consecutive minor numbers this `cdev` instance handles. |


As per the discussion, the anchor is one per entity struct, so what is `count` doing here?

There are resources that have the same feature multiple times. Take a USB Hub, for example. In such scenarios, we can simply create one `struct cdev` representing the entire USB Hub and assign each USB port's entity struct a minor number and a demultiplexer function directs the operations to the intended USB port based on the minor number.

That's the idea behind one `struct cdev` managing multiple entity structs.
  - When there is one `struct cdev` per device, `count` is simply 1 and `cdev.dev` represents the exact device number.
  - When there is one `struct cdev` for more than one device, the count of devices is indicated by `count` and the minor number in `cdev.dev` is the `baseminor`.

---

Make sure you understand this detail well, as it is important to understand `/dev/kvm`.

## Registry of Exposed Entities

`cdev_map` is the character device registry. It is a record of all the devices that are exposed via the VFS.

It is a `struct kobj_map` instance, which is defined in [*root/drivers/base/map.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/drivers/base/map.c?h=v7.2.12). The file also includes the operations defined on a `kobj_map`.

```c
struct kobj_map {
  struct probe {
    struct probe *next;

    dev_t dev;
    unsigned long range;

    kobj_probe_t *get;
    void *data;
  } *probes[255];

  struct mutex *lock;
};
```
> *2 members in `struct probe` are omitted here.*

`kobj_map` declares an array of pointers to `struct probe` linked lists.

| Field   | Description |
| -----   | ----------- |
| `next`  | Pointer to the next `struct probe` in a linked list. |
| `dev`   | The device number. |
| `range` | The number of consecutive minor numbers this `probe` covers. |
| `get`   | The function pointer used to look up the actual device. *More on this later.* |
| `data`  | Pointer to the actual device data, i.e. `struct cdev` for character devices. |


> *`data` is of type `void*`, which is probably because it was used by both character and block devices.*
> 
> *Why `range` is a 64-bit unsigned value, when minor numbers are 20-bit only and we have a unsigned 32-bit container, is discussed later.*

`kobj_map` is quite similar to `chrdevs`. Both declare an array of 255 pointers, each pointing to the head of a linked list that is populated using `(major % 255)`.

---

To understand this registry, we have to understand `kobj_map`. There are four operations defined on it. I recommend you to open [*root/drivers/base/map.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/drivers/base/map.c?h=v7.2.12) and walk along.

### kobj_map_init()

It allocates a zero-initialized instance of `kobj_map` on heap and returns a pointer to it, which is stored in `cdev_map`.

Then it allocates a zero-initialized instance of `struct probe` on heap and every linked list is made to point to it. This is the sentinel probe, responsible for initiating on-demand driver loading. Its device number is set to `1` and the range is set to `~0UL`.

It is unlikely to make sense here, so we will explore the sentinel probe, along with `base_probe`, in `kobj_lookup`. That's where they are used.

It is called by `chrdev_init()` in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n671).

### kobj_map()

This function inserts a `struct probe` corresponding to a `struct cdev` in the registry. It is called by `cdev_add()` in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n466).

The table below lists the arguments this function expects and the actual arguments passed by `cdev_add()`.

| Argument Expected By `kobj_map()` | Argument Provided By `cdev_add()` | Description | 
| ---- | ---- | ---- |
| `struct kobj_map* domain` | `cdev_map` | Pointer to the central registry. |
| `dev_t dev` | `dev` | The device number (major and base-minor). |
| `unsigned long range` | `count` | The number of minor numbers this `cdev` covers. |
| `struct module* module` | `NULL` | *Not relevant.* |
| `kobj_probe_t* probe` | `exact_match` | More on this below. |
| `int (*lock)(dev_t, void *)` | `exact_lock` | *Not relevant.* |
| `void* data` | `p` | Pointer to the `struct cdev` instance. |


Let's understand this function.

---

`MAJOR(dev)` is a macro defined in [*root/include/linux/kdev_t.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kdev_t.h?h=v7.2.12#n10) which is used to extract the major number from a device number.

```c
#define MINORBITS    20
#define MAJOR(dev) ((unsigned int) ((dev) >> MINORBITS))
```

The function starts with computing `n`, which is a difference of two major numbers. `dev` makes sense, but what does `dev + range - 1` imply?

  - The minor number in `dev` is exact, if range is 1. Otherwise, it is the base of a contiguous minor range.
  - Since minor numbers are 20-bit in size, a valid value of range would only have the lower 20 bits set.
  - When `range-1` is added to `dev`, we are modifying only the lower 20 bits in `dev`, unless there is a carryover, which means the requested minor range doesn't fit in the requested major number, so we have to cross the boundary into the next major number.
  - Take major 10 and baseminor 1,048,570, as an example. `dev` would be `11,534,330`. If the range is 40, `dev + range - 1` would be `11,534,369`, which corresponds to major 11. So the range is split across two majors.

Because one `struct probe` corresponds to one major number, `n` is calculating how many `struct probe` are required.

While the logic is sound, its usefulness is questionable.

  - Why a driver would choose a range that splits across two majors? The driver has all the information to prevent it. It can simply ensure that the `(baseminor + range - 1)` does not cross the major number boundary.
  - For some reason, the driver did request a range which splits across two majors. Why does `kobj_map` allow it?

If you ask, "what harm does it cause?" Well, it might not cause any harm, but technically the range is requested under a particular major number, so what's the point of splitting the range across two majors? It should be denied, as the request can not be fulfilled in the requested form.

Also, `__register_chrdev_region()` explicitly avoids this situation and returns an error.
```c
if (minorct > MINORMASK + 1 - baseminor) {
  pr_err(
    "CHRDEV \"%s\" minor range requested (%u-%u) is out of range of maximum range (%u-%u) for a single major\n",
    name, baseminor, baseminor + minorct - 1, 0, MINORMASK
  );
  return ERR_PTR(-EINVAL);
}
```

I am perplexed about this design. However, I understand that if the authors/maintainers have settled on this design, there would be some reason behind it, and I would love to know that.

> *Another thing that I noticed in `__register_chrdev_region()` is `CHRDEV_MAJOR_MAX`, which is defined as 512 in [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n2598), which is `1/8th` of what we have discussed, i.e. 4096. That means, major numbers are artificially capped to 9-bits, at least in character devices.*

---

Anyways, `n` represents the number of `struct probe` instances that will be inserted in the linked list. Since there are only 255 linked lists, a value of `n` greater than 255 is resolved to 255.
> *In normal cases, `n` should be simply 1.*

For some reason, the major number is called `index` here, which doesn't make sense to me.
> *If index implies a position in an array, then it must be directly subscripted into the array. But the index is computed as `MAJOR(dev) % 255`, which is what the `for` loop uses too.*

Then we allocate `n` units of `struct probe` on heap. Each probe's members are set as per the values provided by `cdev_add()`.

`p` is rewound `n` times, as it is proceeded `n` times by the previous loop, before putting the probes in sorted order. The new probe is always added before the sentinel probe.

In normal cases (`n=1`), it is basically:
```c {no-read-time}
struct probe **s = &domain->probes[index % 255];

while (*s && (*s)->range < range)
  s = &(*s)->next;

p->next = *s;
*s = p;
```

### kobj_unmap()

It is called by `cdev_unmap()`.

It starts with calculating `n`, and extracts the major number in `index`.

The outer loop runs `n` times, i.e. the count of major numbers. The inner loop identifies the linked list corresponding to the current major number. The matching probe is found, unlinked from the list, and a pointer to it is cached.

A `found` pointer is used instead of breaking out directly as `kmalloc_objs` has allocated an array of `n` `struct probe` objects. A pointer to the first `probe` is cached and rest of the `probes` are found and unlinked from other lists. In the end, `kfree` is called once for the entire `probe` array.
> *Don't worry about how the kernel knows how many `struct probes` are there to free. `kmalloc`/`kfree` are interface to the Linux kernel's SLUB allocator, which maintains this information.*

### kobj_lookup()

It is called by `chrdev_open()`.

It starts by declaring three variables.
  - Pointers to `struct kobject` and `struct probe`.
  - A variable with a confusing name, `best`, is initialized to all 1s (`~0UL`).

The rest of the code is under a `retry` label. We will explore this shortly.

We identify the linked list and start traversing with its first node.

We create three more variables that resemble the fields in `struct probe`. Next comes the actual logic that determines whether a `probe` is a match.
```c
// Condition 1
if (p->dev > dev || p->dev + p->range - 1 < dev)
  continue;
```

Consider this question: "***what has to be true for an input `dev` to match a particular `probe`?***"
  - A `dev` has a major number and a minor number. A `probe` has a major number, a baseminor, and a range.
  - To match a `probe`, `dev` must be in range of `probe`. That is, the major numbers must be equal and the minor number should be in `[baseminor, baseminor + range -1]`.
  - Mathematically, it is 
    ```c
    (input_dev >= probe_dev) && \
    (input_dev <= (probe_dev + probe_range - 1))
    ```
    In terms of the variables available here:
    ```c
    (dev >= p->dev) && \
    (dev <= (p->dev + p->range - 1))
    ```
  - If you notice, the condition in `kobj_lookup()` is checking the inverse of it, i.e. a `dev` is outside the range of a `probe`, in which case, we simply move on to the next iteration.

When the whole linked list is traversed, and we are on the sentinel probe, the condition must evaluate to false. Let's see if it can.
  - As discussed earlier, the `dev` of a sentinel `probe` is `1`. Every valid `dev` is `>= 1,048,576`. So first condition will fail.
  - The maximum value a valid `dev` could have is `4,294,967,295`. `p->dev + p->range - 1`, on the other hand, is a 64-bit unsigned value with all bits set to 1. In no scenario a valid `dev` is going be greater than this. So the second condition will fail as well.

Therefore, this condition is always true for the sentinel probe.

That's why `range` in `struct probe` is an `unsigned long` value. I hope the sentinel probes are clear now.

---

```c
// Condition 2
if (p->range - 1 >= best)
  break;
```

Since `best` is all 1s, it will always fail for valid probes. Also, `p->range == best`, so it will fail for the sentinel probe as well. However, this condition has more business, and we will revisit it shortly.

The third `if` doesn't have anything useful for us, so it is skipped.

---

Therefore, if the first `if` has passed, we have either found a matching probe, or the sentinel probe. Either way, we move forward.

We extract `owner`, `data` and `probe` in locally reserved variables, followed by calling the `probe` function. The return value is a `struct kobject*`, so we check if `kobj` is not `NULL`, and return `kobj`. Otherwise, we jump back to `retry` and repeat the same thing.
> *More on this below.*

---

`kobj_probe_t` is defined in [*root/include/linux/kobj_map.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kobj_map.h?h=v7.2.12).
```c
typedef struct kobject*  kobj_probe_t(dev_t, int *, void *);
```

`kobj_probe_t` is an alias to a function type that takes 3 arguments and returns a pointer to a `struct kobject` instance.

In `char_dev.c`, we can find two functions with `struct kobject*` as their return type. Both are straightforward.
```c
static struct kobject*
exact_match(dev_t dev, int *part, void *data)
{
	struct cdev *p = data;
	return &p->kobj;
}

static struct kobject*
base_probe(dev_t dev, int *part, void *data)
{
	if (request_module("char-major-%d-%d", MAJOR(dev), MINOR(dev)) > 0)
		/* Make old-style 2.4 aliases work */
		request_module("char-major-%d", MAJOR(dev));

	return NULL;
}
```

When `kobj_map()` is called by `cdev_add()`, it passes `exact_match()` as the argument to `probe`. So, every non-sentinel `struct probe` has its `probe` function pointer pointing to the `exact_match()` function. For sentinel probes, it points to the `base_probe()` function.

If the matched probe is not the sentinel probe, `exact_match` is called and the pointer to the `struct kobject` instance inside the `struct cdev` instance is extracted and returned. `exact_match` gets a pointer to the `struct cdev` instance using `p->data`.

Remember, `kobj_map` was used by block devices as well, which explains why `data` is of the type `void*` and `kobject` acts as a stable anchor inside it. Later on, `chrdev_open()` operates on it, which we will discuss shortly.

If it was the sentinel probe, `base_probe` is called, which calls `request_module()` and initiates dynamic driver loading. The driver is loaded and executed to create the devices. After this, `cdev_map` is updated to include the devices.
> *You might notice what `*index` is doing here. Both the probe functions expect it and none of them use it. I don't know it either!*

`request_module()` may or may not succeed. Regardless of that, `NULL` is returned to indicate that the sentinel probe has tried loading the module and we can look it up again. That's why the `retry` label exists.

This time, when the function reaches the second if block, it will fail, regardless of the module was loaded or not. `best` was initialized with `~0UL` and it was reduced by 1 in the previous attempt.
  - If everything went fine, the current probe is a non-sentinel probe. Even if all the 20 bits of the range are set, it is still magnitudes smaller than `~0UL`.
  - If module loading failed, `p->range` would be `~0UL` as it is the sentinel node, and subtracting one would make it the same as `best`, which indicates that we have already tried module loading, which has failed, so exit now.

---

Let's read `char_dev.c` now. There are lots of functions, which is obvious as they represent the whole lifecycle of a character device, but we don't need all of them.

### Initializer Functions

`cdev_init()` takes a pointer to the `struct cdev` and zero-initializes it. Then it initializes three fields, the important one is the `file_operations` table pointer, i.e. `f_op`.

`cdev_alloc()` is similar to `cdev_init()`, except it allocates the `struct cdev` instance as well.

### chrdev_open()

In [*root/fs/inode.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/inode.c?h=v7.2.12#n2679), there is a function called `init_special_inode()`. It runs whenever an inode for a device is created.

It takes an inode and sets the `file_operations` pointer, i.e. `i_fop`. On line 2684, it sets it to `&def_chr_fops` for character devices, which is defined in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n449).

```c
const struct file_operations def_chr_fops = {
	.open   = chrdev_open,
	.llseek = noop_llseek,
};
```
> *Don't worry about `.llseek`.*

Whenever a character device file is opened using the `open()` syscall, and it was opened for the first time since the device is created, the control eventually reaches `def_chr_fops.open()`, which resolves to `chrdev_open()`. It calls `kobj_lookup()` with `inode->i_rdev` as the device number. As discussed,
  - if the `cdev` representation is already registered with the `cdev_map`, a pointer to the `kobject` instance inside it is returned.
  - if the `cdev` representation is not registered yet, `kobj_lookup()` tries to load the corresponding kernel module and get the device registered with it. If succeeded, the expected `kobject` pointer is returned, otherwise, `NULL`.

If `kobj_lookup()` returns `NULL`, `-ENXIO` is returned, which means ["*no such device or address*"](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/uapi/asm-generic/errno-base.h?h=v7.2.12#n10).

If not null, `container_of()` is used to find the `struct cdev` instance. This pointer is cached in `inode->i_cdev` so that successive operations don't have to undergo lookup.
> *`container_of()` is a wrapper over `offsetof()`.*

Next it extracts the actual `file_operations` table pointer associated with this character device and assigns it to the `struct file` instance's `f_op`. If this table has an entry for the `open()` function, it is called. It is not mandatory, but many drivers provide it. Two possible reasons are:
  1. When a `cdev` represents multiple devices, the `open()` resolves the actual device and operations table associated with the minor, as the cdev only represents the range record here.
  2. If the driver involves per-session state that needs to be attached to the file instance, `open` does that.

That's `chrdev_open()` for you.

---

That's how the character device registry works and helps locating the devices or initiating driver loading.

It is the time to explore miscellaneous devices, which is what `/dev/kvm` is.

# Miscellaneous Devices

The driver has to claim a major number and a minor range to expose its entities to the userspace. If a driver exposes only one entity, it would have to claim one major and one minor. This can pollute the registry and slow down the lookups. Then there are devices which offer the same feature multiple times, like a USB Hub.

The kernel has miscellaneous devices for such scenarios. The miscellaneous subsystem reserves a fixed major number (10), and a driver can simply request a minor number under it. Every registered device gets a `struct miscdevice`.

The VMX silicon resource is also a miscellaneous device. Remember `10/232` or `10, 232`? Now you know what that means.
```bash
$ file /dev/kvm                               
/dev/kvm: character special (10/232)
```

The whole subsystem is defined in two files: [*root/drivers/char/misc.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/drivers/char/misc.c?h=v7.2.12) and [*root/include/linux/miscdevice.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/miscdevice.h?h=v7.2.12).

## misc_init()

It claims major 10 and the minor range, i.e. `[0, MINORMASK]`. It passes `&misc_fops` as the `file_operations` table for this character device.
```c
static const struct file_operations misc_fops = {
	.owner   = THIS_MODULE,
	.open    = misc_open,
	.llseek  = noop_llseek,
};
```

It defines `misc_open` as the `open` function, which we will explore shortly.

## misc_register()

It is used to register a device in the miscellaneous subsystem.

A driver can request a fixed minor, or a dynamic minor.
  - `minor < 255` indicates a fixed minor request.
  - `minor == 255` indicates a dynamic minor request. The dynamic pool is everything above 255.
  - `minor > 255` is invalid and the request is rejected.

If it is a fixed request, the driver traverses `misc_list`, which is a doubly linked list of all the registered miscellaneous devices, to check if the requested minor number is free.

If allocation was successful, `struct miscdevice` is created and added into the misc device registry, i.e. `misc_list`.

**Note: Only 3/9 members are relevant to us. The complete struct can be accessed at [*root/include/linux/miscdevice.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/miscdevice.h?h=v7.2.12#n83).**

```c {no-read-time}
struct miscdevice {
  int minor;
  const struct file_operations *fops;
  struct device *this_device;
};
```

## misc_open()

It starts by extracting the minor number from `inode->i_rdev`. It traverses the misc-registry (`misc_list`) and finds the matching `miscdevice`.

If a match is found, the pointer to the `struct miscdevice` is cached in `c` and the pointer to the `file_operations` table is extracted from it and cached into `new_ops`.

If it is a fixed minor (i.e. <255) and `new_ops` is still `NULL`, the driver associated with the `miscdevice` is not in memory yet. So the module is loaded dynamically with `request_module()` and the list is traversed again to find the `miscdevice` and the operations table. If it has failed, we return `-ENXIO`.

The `miscdevice` is attached to the `struct file` instance's `private_data` field, and the `file_operations` table, which was previously for the misc system, is replaced by the driver's table. If the driver defines its own `open()`, it is executed, otherwise returned.

---

That's the miscellaneous subsystem.

The last detail that we need to explore is how the operations that don't fit in the generic placeholders are accessed.

# Custom System Calls

The driver exists in the kernel space, hence the functions it defines also exist there. These functions are accessed by a userspace application.

Userspace apps rely on system calls to transition to ring 0 (kernel space). That means, we need the same syscall mechanism to access these driver functions. If every function in a driver is defined as a system call, that will pollute the system call table.

Basically, we need a method to define custom system calls, such that
  1. the core system calls table remains untouched,
  2. the lifetime of these custom system calls is of the drivers. The moment the driver is unloaded, they vanish.

The kernel has a dedicated system call for this purpose. It is called `ioctl()`, which stands for "***Input/Output Control***". It is defined in [*root/fs/ioctl.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/ioctl.c?h=v7.2.12).

---

Have a look at [*root/virt/kvm/kvm_main.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12).

Search `"struct file_operations"`. We can find 9 occurrences of it, 8 of which are for actual pointer tables, of which, 4 are relevant to us.
```c {no-read-time}
static struct file_operations kvm_vcpu_fops = {
	.release        = kvm_vcpu_release,
	.unlocked_ioctl = kvm_vcpu_ioctl,
	.mmap           = kvm_vcpu_mmap,
	.llseek         = noop_llseek,
	KVM_COMPAT(kvm_vcpu_compat_ioctl),
};

static struct file_operations kvm_device_fops = {
	.unlocked_ioctl = kvm_device_ioctl,
	.release        = kvm_device_release,
	KVM_COMPAT(kvm_device_ioctl),
	.mmap           = kvm_device_mmap,
};

static struct file_operations kvm_vm_fops = {
	.release        = kvm_vm_release,
	.unlocked_ioctl = kvm_vm_ioctl,
	.llseek         = noop_llseek,
	KVM_COMPAT(kvm_vm_compat_ioctl),
};

static struct file_operations kvm_chardev_ops = {
	.unlocked_ioctl = kvm_dev_ioctl,
	.llseek         = noop_llseek,
	KVM_COMPAT(kvm_dev_ioctl),
};
```

`kvm_chardev_ops` is registered with the `struct miscdevice` instance for `/dev/kvm` and handles system-wide capabilities.
```c
// Line 5586 in kvm_main.c.
static struct miscdevice kvm_dev = {
	KVM_MINOR,
	"kvm",
	&kvm_chardev_ops,
};
```

`kvm_vm_fops` handles the VM-wide configurations.

`kvm_vcpu_fops` handles vcpu related stuff.

`kvm_device_fops` is used for emulated hardware devices inside a virtual machine.

---

`unlocked_ioctl` is the generic handler in `struct file_operations` that maps to the driver-specific function that processes the `ioctl` call.

For example, `kvm_dev_ioctl` is registered in the `kvm_chardev_ops` table. Have a look at its [definition](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12#n5545). A switch-case, that's it.

> *Why it is called `unlocked_ioctl` is not relevant to us. There is `compat_ioctl` as well, but that isn't relevant either.*

That's how we define custom system calls. However, `ioctl` has its own issues, the most important one being the lack of type-safety.

# Anonymous FS

If you have already explored an elementary kvm guide, you'd know that multiple file descriptors are used to work with kvm. This is an excerpt from [*kvm-hello-world*](https://github.com/dpw/kvm-hello-world/blob/master/kvm-hello-world.c).

```c {no-read-time}
struct vm {
  int   sys_fd;
  int   fd;
  char *mem;
};

vm->sys_fd = open("/dev/kvm", O_RDWR);
vm->fd = ioctl(vm->sys_fd, KVM_CREATE_VM, 0);

struct vcpu {
  int fd;
  struct kvm_run *kvm_run;
};

vcpu->fd = ioctl(vm->fd, KVM_CREATE_VCPU, 0);
```

We know that a file descriptor is just an index in an array of `struct file` pointers, and a `struct file` is associated with an inode.

We are creating three file descriptors here, and only `vm->sys_fd` opens the `/dev/kvm` device file. The other two don't even open a file, so what file descriptor we are talking about here?

They belong to an anonymous inode. Let's see what that is.

---

If a driver wants to expose an entity, it has to register it as a device in the device model and create an inode for it in `/dev`. That's a lot of overhead.

To bypass this drama, the kernel has the anonymous inode.

There is a pseudo-filesystem, called the anonymous filesystem (`anon_inodefs`), which is defined in [*root/fs/anon_inodes.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/anon_inodes.c?h=v7.2.12). It is completely invisible to the userspace. It is never mounted anywhere.

This filesystem has only one inode which is allocated by `anon_inode_init()` during boot.

When a driver wants to expose operations on a particular entity struct without registering it as a device and making it public under `/dev`, it uses anonymous inode.

It calls `anon_inode_getfd`, which calls `__anon_inode_getfile()` to create a session with this anonymous inode. The `private_data` of this `struct file` points to the entity struct and `f_op` points to the operations table defined for it.

```c {no-read-time}
// root/fs/anon_inodes.c
static struct file *__anon_inode_getfile(
	const char *name,
	const struct file_operations *fops,
	void *priv, int flags,
	const struct inode *context_inode,
	bool make_inode
){
  struct file* file;
  ....

	file = alloc_file_pseudo(
    inode, anon_inode_mnt, name, 
    flags & (O_ACCMODE | O_NONBLOCK), 
    fops
  );

  file->private_data = priv;
  return file;
}
```

`alloc_file_pseudo()` is defined in [*root/fs/file_table.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/file_table.c?h=v7.2.12#n415). It calls `alloc_file()`,  which calls `file_init_path()`, which initializes this `struct file` instance's `f_op` to the pointer passed by the caller.

Let's track this in kvm_main.c

---

In `kvm_vm_fops`, `unlocked_ioctl` is `kvm_vm_ioctl`. When we call
```c
ioctl(vm->fd, KVM_CREATE_VCPU, 0);
```
... it resolves to
```c
kvm_vm_ioctl(filp, KVM_CREATE_VCPU, 0);
```

Open kvm_main.c at line 5170. For `KVM_CREATE_VCPU`, `kvm_vm_ioctl_create_vcpu` is called. Now go to line 4174. It calls `create_vcpu_fd` on line 4257. Go to line 4132. It calls `anon_inode_getfd`.

In case of `KVM_CREATE_VM`, `anon_inode_getfile()` is used instead. Both are same, under the hood.

# Epilogue

So, what is a file? It's an interface to access a resource.

What is `/dev/kvm`? It's an interface to access the operations defined by the Linux kernel to access the virtualization capability in the CPU.

That's what is hidden behind
```c
open("/dev/kvm", O_RDWR);
```
... the spine of every virtualization program that uses KVM.

---

I have successfully taken the first step in my virtualization journey. I hope the lessons I have learned might help you in yours.

I have tried to honor my words in "notes for the reader" as much as possible. I welcome feedback and corrections on this text.

Thank you.
