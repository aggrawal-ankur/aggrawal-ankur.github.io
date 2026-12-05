---
title: "What is /dev/kvm in KVM? <symlink>"
publishDate: "2026-10-26"
# updatedDate: "2026-M-D"
description: "This text aims to understand the /dev/kvm device used in KVM."
tags: [ linux-arch, linux-kvm]
draft: true
---

# Premise

A text about KVM is, kind of incomplete, if it doesn't mention `/dev/kvm`. Almost all elementary writings about KVM has `/dev/kvm` in them.

The articles that I have read on the internet defines `/dev/kvm` as a "***character device file***" and immediately proceed to use it. The definition is not incorrect, but it is useful only to the people who already understand what a character device file (or a file, in general) is, and I am not one of them.

For me, files are either "text" or "binary". From that standpoint, the definition of a file seems pretty clear. However, when I saw the types of files in Linux, I was surprised. It didn't took much before I realized that the loose definition I had of a file isn't enough.

I realized that I don't understand "***what a file means to the Linux kernel***", let alone knowing the three words that define `/dev/kvm`.

Therefore, this writing is an attempt to understand files in Linux so that I can understand `/dev/kvm` and move in my virtualization journey.

I prefer long writings, instead of a series of short articles. This is a significant time, energy and attention investment for a reader. Therefore, below are some notes for you so that you can evaluate if this writing is worth your valuable time, energy and attention.

# Notes For The Reader {collapsed} {no-read-time}

1. I have used the [*Linux v7.2.12*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/?h=v7.2.12) source tree as the reference for this exploration.

2. This writing explores various structures in the virtual file system (VFS). However, VFS is vast and this writing not an exhaustive guide about it.

3. Many of the data structures that are relevant to this discussion have a lot of fields in them. Many fields, however, were observed to have no relevance in this pursuit. Therefore, they are omitted. The rest of the members follow the same ordering as in the original structure.

4. Exploring the source is an exhaustive task. So I expect the code to be in a certain formatting style. Therefore, I have formatted the structures to my liking.

5. Structures in the kernel are observed to have two kinds of comments. 1) A huge block of multi-line comment explaining each member before the structure is defined, and 2) comments tied to specific members in a struct. Some comments were useful, others were not. I have removed the comments entirely.

6. Steps 3, 4 and 5 were taken to improve the signal. Formatting the source code and removing the comments doesn't change the implementation. The code is not altered by any means.

7. For all the struct definitions, links to the official [*git.kernel.org*](https://git.kernel.org/) web interface are provided to access the original definitions. All links are accessible to the best of my knowledge. However, a `502 Bad Gateway` error is observed sometimes and it gets resolved automatically on a refresh.

8. This is purely an investigative work. I have used the source code to build this understanding and it is possible that my interpretation of certain details is not how the kernel authors/maintainers perceive them. If my interpretation feels incorrect, I welcome your perspective and corrections.

9. While I name this an *exploration (or expedition)*, it is important to understand that it doesn't mirror how I understood it. I have gone astray multiple times. If I mentioned everything in its raw form, it's meaning and worth will be questionable to you. Therefore, it has the exploratory nature but it is still guided by a version of me who has already achieved the objective. Also, it has gone through editorial work which, by design, removes some of the rawness.

---

As a reader myself, I absolutely hate when a text doesn't respect my time, energy and attention. While writing this, I have tried my best to follow the standards I expect from such a text. I have been honest when I understand something and when I don't.

The text has gone through multiple rounds of editorial work. As much as I have written new words, I have polished the existing ones on a daily basis. Every morning starts by polishing the work that already exists. The proof is in the `git` [history](https://github.com/aggrawal-ankur/aggrawal-ankur.github.io/commits/main/src/content/post/kvm/dev-kvm.md).

Still, it is a significant investment of your time, energy and attention. So I recommend you to evaluate thoroughly before committing to it. I have confidence in my work, but in the end, I am also a human, and can be wrong.

If you do commit to it, you won't be disappointed. However, if you do get disappointed, I owe it and I am committed to improve it.

# Where to start this exploration?

I am taught to explore the definition of a thing, followed by its types. However, that strategy didn't worked here. The reason is the wide mismatch between what I think is a file and what it means to the Linux kernel. 

To identify that gap, I have explored some questions and eventually, I have come to the realization that exploring the types of files in Linux is the real entrypoint to understand this gap. After that, we can think about files.

Therefore, we will start from the types of files in Linux.

# Types of Files in Linux

Briefly, there are seven types of files in Linux.

| Sr. | File Type | Symbol | Description |
| --- | --------- | ------ | ----------- |
| 1 | Regular File | "-" | or an ordinary file, contains data and can be read from or written to. |
| | | | They come in different types. For example: text files (contains human-readable data), binary files (contains machine-readable data). |
| 2 | Directory File | "d" | or folders, are files that contain references to other files. |
| 3 | Link File | "l" | is a file that points to another file. They come in two types: *hard links* and *soft links*. |
| 4 | Character Device File | "c" | are files that represent devices capable of sending and receiving data character-by-character. |
| | | | Keyboards and serial ports;<br>`/dev/null`, `/dev/tty`, etc. |
| 5 | Block Device File | "b" | represent devices that transfer data in fixed-size blocks (e.g., hard drives, SSDs). |
| 6 | Pipe | "p" | is used for inter-process communication, streaming data from one process to another. |
| 7 | Socket | "s" | is used for data exchange between processes, locally or over a network. |

CHANGE THE DEFINITION OF CHARACTER DEVICE FILES TO ACCOMMODATE THE FACT THAT KVM IS THAT AS WELL BUT NO CHARACTERS ARE INVOLVED THERE.

> *The "symbol" attribute is visible in `ls -l` as the first thing.*
> 
> *"Pipes", and "sockets" aren't relevant to this pursuit, so they are not discussed.*
> *Block devices are somewhat relevant, so they are explored just enough.*

---

If this list feels strange, it did its job. "*A file is more than just the bytes on disk*".

Let's begin our exploration from what we already know about files.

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

The VFS has certain constructs to enable this "unification". One of these is "function placeholders", which represent a general set of operations that are applicable on a file.
> *What about the operations that don't fit in the general set?*
> *It is discussed later.*

These placeholders are filled by a driver implementation. Since storage devices are accessed via a storage filesystem, the storage filesystem registers its functions with the VFS.

That's how multiple implementations are hidden behind a unified interface.

These placeholders are defined as function pointers with the following syntax.
```c
return_type (*operation)(args);
```

Here, `operation` is a pointer to a function that takes `args` as arguments and returns a value of type `return_type`.

For example, the VFS has a placeholder for the read operation.
  - Each storage filesystem driver has a function that calls the appropriate storage hardware driver with the required information to read a file.
  - This function is registered under the `(*read)(...)` placeholder by that storage filesystem driver. Whenever `read` is called, the control reaches this function.
    ```c
    // Conceptually ....
    read = &fs_specific_read;
    ```

> *While the information above is conceptually accurate, there are a few extra steps in between. How a call from the userspace reaches the intended handler in the kernel space is discussed later.*

Without the VFS, the caller has to figure out everything in order to read a file. With the VFS, the search is shifted to the kernel. The caller simply specifies the operation and the kernel figures out how to perform it.

---

If you look at it closely, a "file" is effectively "a bunch of bytes" on the disk, "***in case of storage devices.***" Since storage devices operate on blocks, reading such a file is essentially reading a set of blocks.

"***Does that mean, the storage device has decided "what a file is" and what "reading a file" is?***" It seems so.

"***Does that imply our current definition of files is dictated by storage devices?***" Well, what else do we consider a file, anyways!

If it is right, then replacing the storage hardware with something else should also change the definition of "file" and what "reading that file" is!

From this perspective, a "file" is simply an abstract idea and an implementation decides its definition. The storage hardware is one such implementation that defines a file as "a sequence of bytes".

Similarly, a filesystem is an abstraction to manage files.

Then what is a file, as an abstract idea?

---

In case of text/binary files, we have bytes that reside on a storage device. We have certain drivers that implement operations on these bytes, like read/write. We can have multiple such files on a single storage device.

  - If we consider the storage device a resource, then "bytes on the disk" is a particular entity of that resource, and there can be multiple such entities.
  - The resource's driver defines a set of operations on these entities.
  - The resource can keep these entities private to itself, or make them available to the rest of the system.
  - If the resource wants its entities to be available to the rest of the system, it has to register them with a filesystem recognized by the VFS.
  - When a caller, let's say, a userspace application, requests an operation on an entity, the VFS looks up the entity's VFS record and invokes the function registered by the resource for that operation.

---

Right now, we are assuming that the storage device has only one kind of entity, i.e. "a bunch of bytes on the disk". However, it is not limited to it.

A storage device has a lot of attributes, each of which requires equal attention for the storage device to function properly. Take "power management", for example. A storage device can't operate without power, but does the userspace have any business with this attribute? No.

A complex resource could have a large variety of attributes, many of which have no business in the userspace. If the resource is allowed to define only one kind of entity, it is effectively making the entire resource available to the userspace. That's the weak point in our model.

The resource must be allowed to create multiple kinds of entities that map to different attributes of the resource.
  - Each type of entity would have a defined set of operations.
  - Different types of entities could be registered under different filesystems.

This allows a resource to expose only the selected features.

Now the model becomes:
```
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

The entities that have a VFS record are available to the rest of the system through the VFS, while the entities that don't have a VFS record remain private to the kernel.

---

Therefore, we have a resource that defines one or more types of entities, each with a specific set of operations to access and modify them.

If the resource makes its entities accessible to the rest of the system, through the VFS, an entity's representation in the VFS is what a file is.

To open a file, we create a session with the entity's VFS representation.

---

Let's apply this definition to the file types listed in the aforementioned table.
> *Please note that it includes details which aren't explored yet. Don't worry about them.*

  1. When the resource is a storage hardware, the entity is "a bunch of bytes on the disk", with operations, like `read`/`write`.
  2. When the resource is a filesystem's "name-to-inode" table, the entity is "a directory", with operations `getdents`, `lookup`, and `unlink`.
  3. When the resource is a path string, the entity is "a symbolic link", with operations like `readlink` (resolving the target path).
  4. When the resource is a raw block-addressable hardware (like an SSD without a filesystem on top), the entity is "a block device", with operations like `read`/`write`, and `ioctl`.
  5. When the resource is a non-block hardware device, a CPU silicon capability, or a software construct, the entity is "a character device" (like `/dev/kvm` or `/dev/null`), with operations like `ioctl`, `mmap`, `read`/`write`.
  6. When the resource is the network stack, the entity is "a socket", with operations, like `read`/`write`.
  7. When the resource is an in-memory kernel data structure, like a ring buffer, the entity is "a pipe" (used in IPC), with operations, like `read`/`write`.

In all the cases, the file is the VFS record of the entity.

---

***Therefore, the virtual filesystem is an accessibility layer connecting entities defined by different resources with callers via a unified interface. The VFS record representing these entities is what a file is.***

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

The structures that implement the aforementioned design don't exist in isolation. Their shape is heavily influenced by one another, which naturally creates a circular dependency and makes grasping them hard.

Most of the fields will be clear in this section only, however, some of them require understanding the resource part. Therefore, those fields are revisited in the resources section. For transparency, I have flagged those fields, so I recommend you to be chill about them.

## An Entity's Representation

***An inode (index node) is an entity's representation under a filesystem in the VFS. It contains everything the OS needs to know about the entity, except its name (the why is discussed later).***

Since entities are registered with a filesystem, inodes are local to a filesystem as well. As a result, the same inode number can exist in multiple filesystems.

An inode is a reference-counted object. As long as there is a reference to it, it will exist. The moment it drops to 0, and there is no session actively using it, it is released.
  - If the inode is for a regular or directory file, the associated entity is deleted as well.
  - If the inode is for a symbolic link, only the inode and the associated path string are released. The file it points to remains unaffected.
  - For device files, only the inode is released. The device representation remains unaffected.
  - Pipes and sockets work differently and aren't relevant here.

> *All the unknown terms are discussed in appropriate sections later.*

---

**Note: Only 15/56 members are relevant to us. The complete struct can be accessed at [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n762).**
```c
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
| `i_nlink` | Number of references (hard links) pointing to this inode. Discussed later. |
| `i_rdev`  | Device number. Only meaningful for character and block device files. Discussed in the devices section later. |
| `i_size`  | File size in bytes. For regular files, indicates content length; for device nodes like `/dev/kvm`, it is 0. |
| `i_atime_sec`, `i_atime_nsec` | Timestamp of the last file access (seconds and nanoseconds). |
| `i_mtime_sec`, `i_mtime_nsec` | Timestamp of the last file content modification (seconds and nanoseconds). |
| `i_ctime_sec`, `i_ctime_nsec` | Timestamp of the last inode status/metadata change (seconds and nanoseconds). |
| `i_fop` | Discussed later in the devices section. |
| `i_cdev`<br>in the last union | Pointer to `struct cdev`. Discussed in the devices section later. |
| `i_link`<br>in the last union | Pointer to the target path string when the inode represents a symbolic link. Discussed later. |


For files stored on storage hardware, the storage filesystem needs to manage some metadata about their "bytes", like the actual physical blocks that hold them on the disk. It is stored in a storage-filesystem-specific structure, which is also called an inode, specifically, an "***on-disk inode***".

The layout of the VFS inode is generic. It contains fields which aren't relevant to storage filesystems. If it is used as an on-disk inode, it would waste a lot of bytes. Moreover, different storage filesystems do it differently, that's why on-disk inodes exist.

On-disk inodes are read from the disk and VFS inodes are generated from them on-demand.

> *This exploration has no business with on-disk inodes, so throughout this discussion, we will use the term 'inode' to represent a VFS inode.*

## An Open Session

While an inode maintains the permanent record of an entity in the VFS, a caller can not operate on the entity until a session with its inode is created.

***A*** `struct file` ***object represents an active, open session with an inode. It contains the per-session state needed to interact with the entity.***

**Note: Only 7/19 members are relevant to us. The complete structure can be accessed at [*root/include/linux/fs.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fs.h?h=v7.2.12#n1255).**

```c
struct file {
  fmode_t f_mode;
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
| `f_mode` | Bitmask of internal kernel access modes (e.g. `FMODE_READ`, `FMODE_WRITE`, `FMODE_LSEEK`). |
| `f_op`   | The driver defines an operations table for the entity. A pointer to it is cached here, so that the driver can be invoked without any search overhead.<br>**Make sure not to confuse it with `i_fop` in an inode. There are differences which are explored in the devices section.** |
| `private_data` | Generic pointer used by drivers to attach per-session state. Discussed in the devices section later. |
| `f_inode` | Pointer to the underlying `struct inode`. |
| `f_flags` | Flags passed while creating a session with an inode. For example, `O_RDWR` and `O_CLOEXEC`. |
| `f_pos`   | Current byte offset in the file.<br>Relevant to regular files, directories and block devices.<br>Irrelevant to non-seekable files like `/dev/kvm`, pipes, and sockets. |
| `f_ref`   | A `struct file` instance can be shared across processes via `fork()`, or file descriptors can be copied using `dup()` or `dup2()`, in which case, they point to the same `struct file` instance and this field **counts those references**.<br>The `struct file` instance and the per-session state are released only when `f_ref` drops to 0. |


"***In this text, we will use the term "file" to represent what we perceive as a file and `struct file` to represent the per-session metadata.***"

## Directory Files

The data blocks of a regular file consist of bytes, be it text or binary. The data blocks of a directory file contain an array of records mapping human-readable strings to inode numbers.

Reading these directory files from disk every time we navigate a path would be very slow. Therefore, the kernel caches each entry present in a directory file in RAM using `struct dentry`.

## An Entry In A Directory File

An entry in a directory file is represented by `struct dentry`, which stands for "directory entry".

**Note: Only 5/16 members are relevant to us. The complete structure can be accessed at [*root/include/linux/dcache.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/dcache.h?h=v7.2.12#n93).**

```c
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
| `d_name`   | The filename component of a directory entry. |
| | In `/path/to/a/file`, the `d_name` for the dentry representing `file` would be `"file"`; for `to`, it will be `"to"`. |
| `d_inode`  | Pointer to the associated `struct inode`. |
| `d_shortname` | An inline character buffer union. |
| | If the filename is short enough (like `"kvm"`), the string is stored directly inside this field to avoid a second heap allocation. Otherwise, it is allocated on heap. `d_name` points to whichever is used. |
| `d_children` | Head of the linked list containing all child dentries for a particular directory file. |
| | Meaningful only if this dentry is for a directory file. For a leaf node, like `"kvm"` in `/dev/kvm`, this list is empty. |


You may have noticed that the function of `d_children` is that of a pointer, but it is defined like a structure. It is defined in [*root/include/linux/types.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/types.h?h=v7.2.12#n208).
```c
struct hlist_node {
  struct hlist_node *next, **pprev;
};

struct hlist_head {
  struct hlist_node *first;
};
```

So, it is a pointer. But why this indirection? It's not relevant, so I have skipped it.

## Why an inode lacks a filename?

A filename can be classified as metadata, so it should go into inode. However, that's not the case.

*I have found two points that I can understand and reason about. However, there can be more as well. Plus, I can't guarantee historical accuracy here. So I'd love to know more about it.*

### 1. Fixed Size Inodes

The concept of inode is not recent. It dates back to 1969 during the creation of the first version of the UNIX operating system.

Systems these days have generous resources, be it memory or processing, which was not used to be the case historically, at least in the 50s, 60, or 70s, when these concepts were being designed. Therefore, the design had to be efficient.

A filename isn't fixed. It could be renamed to shorter or longer lengths. Since memory was a scarce resource back then, keeping the filename separate from the rest of the metadata keeps the size of an inode fixed and makes on-disk lookup an `O(1)` operation.
```c
byte_off = inode_table_base + (inode_number-1) * sizeof(on_disk_inode);
```
> *Valid inodes start at 1, that's why the formula subtracts 1 to adjust the math.*

### 2. Multiple Names (Link Files)

A directory file maps human-readable names to inodes. Is it possible to map more than one name to an inode? That's the idea behind "***link files***".

***A link file is a mechanism to create an alternate reference to an existing file without copying its contents.***

There are two kinds of links: "***hard links***" and "***soft links***". Soft links are also called symbolic links or symlinks, in short.
  - Mapping a human-readable name to an inode is what creating a hard link means.
  - Mapping a human-readable name to a path is what creating a soft link means.

---

Link files are conceptually comparable to shallow copy in programming. For example, updating `*y` in the snippet below updates `x` too, as both of them point to the same entity.
```c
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
  - When `i_nlink` drops to 0, and there is no active session pointing to it, the inode is released, as discussed earlier.

---

Soft links, on the other hand, are mapped to a path, instead of an inode. But how is it possible, as a dentry maps a name to an inode?

A hard link only creates a new dentry, but a soft link creates an inode as well. The name of the soft link maps to this freshly created inode. Its `i_mode` has the `S_IFLNK` bit set and `i_link` (the last union) stores the path to the target file.

---

"***But why would we want to create multiple names for the same inode?***"
  - Suppose a file's permanent location is A, but we need to access it from location B as well **without copying its content**.
  - All we have to do is to create a hard link to the file's inode at location B. Now, both A and B point to the same inode.

The genius of soft links is used in version switching. It's like creating a permalink for a resource whose destination is not fixed by design.

## Organizing Open Sessions

In userspace, a file is generally opened by calling `open()` or similar functions. That happens inside a process. Therefore, the kernel organizes the open sessions on a per-process basis using `struct files_struct`.

The kernel organizes the active file sessions using an array of pointers to `struct file` objects.

When a new session is created, a pointer to its `struct file` instance is cached in this array and the corresponding array index is returned to the caller in the userspace. This index is what we call "***a file descriptor***".

This integer is process-local and opaque, so it doesn't reveal the internal kernel state. It is the key for a caller in the userspace to perform operations on the underlying entity.

Technically, there is a limit on how many sessions a process can create, which means, we can avoid subsequent heap allocations for the pointer array. But a process rarely opens more than a few sessions simultaneously, which means, most of the capacity will sit idle, thus wasted.

Therefore, the kernel allocates a defined set of slots during the first heap allocation, i.e. the allocation of `files_struct`, while subsequent heap allocations are used only when the existing slots are exhausted.

---

In practice, we need more than just the array of pointers to manage these "active sessions". For example:
  - We need to know which indices are valid in the array.
  - A process could be multi-threaded, which means all the threads will share the same `struct files_struct`. Therefore, concurrency must be ensured to avoid race conditions.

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
> *`__rcu` is not relevant here. We can safely skip it.*

Just like many other structures in the kernel, `files_struct` is also reference-counted, where `count` refers to the number of threads sharing this structure.

POSIX requires that `open()` must always return the lowest unused integer. `next_fd` caches the lowest integer below which the kernel thinks no free slot is available.

---

The initial array of pointers to `struct file` objects is called `fd_array[64]`. It creates a pool of 64 file descriptors.

Similarly, `open_fds_init[1]` is the initial 64-bit bitmap that tracks which indices in the `fd_array` are currently valid.
  - It is declared as a singleton array, which definitely looks odd.
  - With array decay, it effectively becomes an `unsigned long*` variable, which means, we don't have to use `&` to get its address.

When the fd array and bitmap are reallocated, there must be pointers in `files_struct` that are updated to point to them instead. `struct fdtable` provides these pointers.

**Note: Only 3/6 members are relevant to us. The complete struct can be accessed at [*root/include/linux/fdtable.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/fdtable.h?h=v7.2.12#n24).**
```c
struct fdtable {
  unsigned int   max_fds;
  struct file  __rcu **fd;
  unsigned long *open_fds;
};
```

`fd` and `open_fds` point to the initial objects, i.e. `fd_array[64]` and `open_fds_init[1]`, respectively, in the start.

When the initial objects are exhausted, and new objects are allocated, the pointers in `fdtable` are updated to point to them.

However, just like the initial objects can be exhausted, so can the reallocated ones, in which case, we have to repeat the process. We can do this, as long as the session limit is not exhausted.

---

As stated previously, all the threads in a multi-threaded process share the same `files_struct`. That means, it must support concurrent access.

Suppose there are 5 threads accessing a `files_struct` instance.

One of the threads finally exhausted the existing slots, so new slots are allocated on the heap.

At this very moment, the other 4 threads are still using the older versions of `fd_array` and `open_fds_init`. We have to update two pointers, i.e. `fdtable.fd` and `fdtable.open_fds`, which is not an atomic operation. Between the first and second update, the other threads are still accessing the existing records, which will lead to a mismatch.

The kernel solves this problem by allocating a new `fdtable` object every time the fd array and bitmap are reallocated. The new `fdtable` points to the newly allocated objects.

The `fdt` field in `files_struct` points to the currently active `fdtable` object, which points to the currently active fd array and bitmap. Once the new `fdtable` is ready, `fdt` is updated to it in an atomic operation.

Once no thread is still reading the old `fdtable`, the kernel frees the old tables/arrays, while the inline `fd_array` and `open_fds_init` simply sit unused inside `files_struct`.
> *How the kernel identifies if any thread is still using the old fdtable is not relevant to us.*

---

We have already explored the structures that store the metadata. The next detail is how the VFS defines operations on these structures.

## Operations on Entities

We know that a resource defines different types of entities and operations that are applicable on them. These operations are implemented by the resource's driver. The resource has to register these operations with the VFS.

In this section, we will discuss how this registration works and how these operations are eventually invoked.

First of all, the method discussed here is not exclusive to a resource only. It is a general pattern used globally in the Linux kernel. Even inodes use them.

---

If you are aware of object oriented programming, you would know that we define a class, which would have some members and methods. When an object is created, it has all those members and methods.

That's the thing we have to implement, but in C. Basically, we need `object.method(args)` like semantics in C.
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

We can simply call the functions to perform a deposit/withdraw. But we need `object.method(args)` semantics!

Since C doesn't allow functions inside structures, we can declare function pointers.
```c
struct BankAccount {
  uint8_t type;
  int balance;

  void (*deposit)(struct BankAccount*, unsigned int);
  void (*withdraw)(struct BankAccount*, unsigned int);
};
```

Now we have `object.method(args)` like semantics. All we need to do is to point these members to the actual functions.
```c
struct BankAccount myAcc = {
  .deposit  = &acc_deposit,
  .withdraw = &acc_withdraw,
};

myAcc.deposit(&myAcc, 1000);
myAcc.withdraw(&myAcc, 200);
```

Right now, we have two function pointers, so 16 bytes per-instance. How about 20 function pointers and 1000 instances? `(20*8)*1000` is `160,000` bytes, or ~156 KiB. The memory required is growing linearly with number of instances.

The functions are defined once, so their addresses are fixed. How about combining these function pointers into one structure and initializing one instance of it on static storage? Every `struct BankAccount` instance will carry only one pointer, regardless of how many actual function pointers are defined. The overhead per-instance is constant now.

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

The complete implementation can be accessed via this [*GitHub Gist*](https://gist.github.com/aggrawal-ankur/4a6265ba09a93bc78b4eb9c99171a23c).

---

The VFS provides several `operations` templates. Our focus needs to be on `struct file_operations`.

A resource creates one instance for each type of entity it wants to expose and populates the relevant function pointers; the rest are automatically `NULL`, as it is initialized on static storage.

When an entity of that type is created, a pointer to the relevant `file_operations` instance is stored in its inode.
> *This is largely true, but involves a detail which we will discuss in the devices section.*

When a session is opened with an inode, the `file_operations` field of the inode is copied into the `file_operations` field of the `struct file` instance.

---

Earlier I mentioned that the `(*read)` placeholder in the VFS (i.e. `file_operations`) is not what the userspace `read()` resolves to.

This is the last detail we will explore, before starting the resource side.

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

That's all we need to know about the Virtual FileSystem. It is definitely a fraction of it, but enough for us, given the pursuit.

It's time to explore the resource that creates these entities and operation tables.

# The Resource Behind a File

The resource could be broadly classified into three categories: '***physical***', '***silicon***', and '***virtual***'.

  1. Storage hardware, or a keyboard-mouse pair, is a physical resource.
  2. A capability in the CPU Silicon, like virtualization in x86 processors, is a silicon resource.
  3. A software construct running entirely in the kernel space is a virtual resource.

---

Normally a "device" is associated with physical hardware, something that can be touched, like a mouse, or a keyboard. However, the concept of "device" is much broader, just like files are more than "bytes on a disk".

From the perspective of the kernel, an entity along with its representation in the device model is what a device is. Because a resource can organize its attributes across multiple entities, there can be multiple devices for a single resource.

For example, I have a wireless mouse attached to this system. It's a single resource, but its representation is divided across two "devices".
```bash
→ ls -la /dev/input/by-id/*mouse*
lrwxrwxrwx 1 root root 9 Dec  5 07:43 /dev/input/by-id/usb-MOSART_Semi._2.4G_RF_Keyboard___Mouse-if01-event-mouse -> ../event7
lrwxrwxrwx 1 root root 9 Dec  5 07:43 /dev/input/by-id/usb-MOSART_Semi._2.4G_RF_Keyboard___Mouse-if01-mouse -> ../mouse2

→ readlink -f /sys/class/input/event7/device /sys/class/input/mouse2/device
/sys/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.1/0003:3938:1032.0003/input/input9
/sys/devices/pci0000:00/0000:00:14.0/usb1/1-2/1-2:1.1/0003:3938:1032.0003/input/input9
```

The VMX capabilities, on the other hand, are represented by a single entity struct, called `struct miscdevice`, which we will explore later.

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

---

That's how a resource is represented in software. The next step is to export it to the userspace.

# Exporting a Device to Userspace

`devtmpfs` is a pseudo (RAM-only) filesystem, designed to manage the VFS specific state for an entity struct. It is mounted at the `/dev` directory.
> *We do not need to understand what mounting a filesystem means.*
> 
> *Just remember that the inodes and dentries associated with all the entities exposed to the userspace are present in the `/dev` directory file.*

The kernel provides two ways to create the inode/dentry for a device.

  1. Load the driver, create the device(s) and the corresponding inodes and dentries. The inode is not connected with the device until the first session is created. This is done using `modprobe`.
  2. Create only the inode/dentry and defer the rest until the first session is opened with the inode. This is done using `mknod`.

When a driver is built into the kernel binary (`vmlinux`), it already exists in the memory.

  - When a physical resource is detected, the corresponding driver in memory is invoked and the devices and the associated inodes/dentries are created. This could happen either at boot time or while the system is running.
  - For pseudo/silicon resources, the kernel has a statically compiled list of drivers that need to be loaded during the boot time.

When a driver is compiled as a kernel module (`.ko`), it is not loaded until the need for it arises.
  - When a physical resource is detected whose driver is not already in memory, the kernel checks if it is compiled as a kernel module, and if it is available, it loads it.
  - A pseudo/silicon resource can't be detected like this. Therefore, the kernel creates their inodes/dentries during the boot time using `mknod`. When a session is created with the inode, that becomes the trigger for the driver to load and create the device(s).

`modprobe` can also be used to trigger the process, instead of creating inodes/dentries during boot. However, `modprobe` requires root privileges, but inserting a wireless mouse doesn't. `mknod` requires root privileges as well, but the boot process already has them, and opening these statically created inodes during runtime doesn't require root privileges. That's why `mknod` is preferred for drivers that are compiled as external modules.

When a programmer writes a driver, they can use either of the methods, as they generally have root privileges in their environment.

---

There are two questions in the ideas above.
  1. In the first method, the inode is not linked with the device. So how the kernel will search the device (entity struct) corresponding to an inode?
  2. When the inode/dentry is created statically, how the kernel will locate the driver (and load it if not already) and the specific entity struct created by that driver?

We need a token of some sort to identify the driver and a particular entity struct created by it.
  - When the inode is created after the device, basically any unique token could be used, as the inode is simply give that token.
  - However, when the inode is generated first, the token has to be fixed, otherwise, we won't be able to find the driver and the entity struct.

If the driver is already loaded, we only have to find the device. But if the driver isn't loaded, we have to locate and load the driver, execute it so the device can be created, followed by returning a pointer to the device.

Organizing the search at two levels allow us to fasten the lookup, instead of traversing a flat registry.
> VET THIS.

Therefore, both the driver and the device need a unique token, respectively.

Next, we need a registry of registered tokens and the corresponding devices. But there are different entity structures, so how the registry is supposed to point to them? We need a common pointer.

  - A typed pointer to the entity is not possible.
  - A `void*` can not be used because it lacks type information, which is required to extract the `file_operations` table pointer from the entity struct.

If we can get a stable anchor inside the entity struct, we can put the token pair, `file_operations` pointer and other stuff important for the userspace inside it. This way, the userspace can only access the fields it needs, the registry gets a pointer to the entity, and `offsetof()` could be used by the driver to obtain the pointer to the entity struct when it is given this pointer (anchor).

We can embed this "anchor structure" in the entity struct to avoid managing its lifetime separately.

This works for tokens that are registered already. What about tokens that are simply not registered yet? This is relevant to inodes created statically using `mknod`.

We need a catch-all entry in the registry that catches all the unregistered tokens and uses the token to discover and load the driver, create the device and return a pointer to the anchor structure.

---

That's how the Linux kernel implements it.

## Formalization of the Terminology

### Token

The token is called "***device number***". It is a 32-bit unsigned integer (`dev_t`).

It is split into two parts, called "***major***" and "***minor***" numbers.
  - The lower 20 bits make up the minor number and the upper 12 bits make up the major number.
  - Therefore, there are 4096 major numbers and over a million minor numbers per major number (1,048,576, to be exact).

It is computed as: `(major << 20) + minor`.

Major 0 is unused.
  - For inodes corresponding to non-device files, `i_rdev` is 0 to indicate that it is not for a device.
  - Major 0 is used as a way to tell the token allocator to find a major number dynamically.

### The Registry

There are two registries and each entity structure is classified into one of them before it is exported to the userspace.
  1. Block Devices
  2. Character Devices

The registry is a `struct kobj_map` instance.
> *More on this later.*

Both the classifications have used `kobj_map` as their central registry, but recently, block devices have switched to `xarray` instead. This is the exact commit [*e418de3a*](https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/commit/?id=e418de3abcda8b102f737919e830024d1455938f).

---

The block device classification is used for devices that handle data in terms of blocks. For example, storage hardware.
  - However, the storage hardware isn't entirely a block device from the perspective of the kernel.
  - The part that reads/writes data in the blocks exposed by the hardware is exposed as a block device, while the rest of the attributes are exposed as character devices.

Therefore, block devices have a very strict use case.

Character devices, on the other hand, are best understood as a "***catch-all category***". If a device needs to be exposed to the userspace and it is not a block device, it is simply classified as a character device.

For proof, open the `/dev` directory in a GUI file manager, click on any file, and look at the bottom. If you leave directories and symlinks, most of the remaining files are character device files. For example, `kvm` and `video0` are character device files. What "characters" do they even deal with!

A character device is simply an interface to expose a device to the userspace. It could be backed by an resource. *That's why it is a catch-all category.*

> *I don't know the logic behind the name "character devices". But I'd love to know.*

Since `/dev/kvm` is a character device, that's what we will explore.

# Character Devices

The character device registry (`chrdevs`) is defined in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12).

There are two ways in which a driver can request a major number.
  1. Ask a specific major number and allocation would be denied if it is not available. `register_chrdev_region()` is used for this purpose.
  2. Just ask one and let the token allocator find one dynamically. `alloc_chrdev_region()` is used for this purpose.

> *They are discussed in detail later.*

The token allocator asks the driver to specify the count of minor numbers it needs, corresponding to a major number.
  - The driver has to specify the lower bound minor number and the count of minor numbers.
  - Therefore, the final range that the driver reserves is `[baseminor, baseminor + count - 1]` for `major`.

Therefore, a driver can claim 
  1. a single major and minor number.
  2. a set of contiguous minor numbers corresponding to a major number.
  3. all the minor numbers corresponding to a major number, effectively claiming the whole major number.
  4. different sets of minor ranges corresponding to different major numbers.


## Registry of Range Reservations

Whenever a driver requests a major number, the token allocator creates a `struct char_device_struct` instance for it, upon successful allocation. It is defined in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n32).

```c
#define CHRDEV_MAJOR_HASH_SIZE 255

static struct char_device_struct {
  struct char_device_struct *next;

  unsigned int major;
  unsigned int baseminor;
  int minorct;

  char name[64];
} *chrdevs[CHRDEV_MAJOR_HASH_SIZE];
```
> *One field is omitted here.*

We can break it in two parts: the struct declaration, and the array declaration.
```c
struct char_device_struct {
  struct char_device_struct *next;

  unsigned int major;
  unsigned int baseminor;
  int minorct;

  char name[64];
};

static struct 
char_device_struct *chrdevs[CHRDEV_MAJOR_HASH_SIZE];
```

A `struct char_device_struct` represents one contiguous range reservation. These structures are organized into linked lists, instead of a flat registry, and `chrdevs` is an array of pointers to these linked lists.

| Field | Description |
| ----- | ----------- |
| `next`  | Points to the next `struct char_device_struct` in the linked list. |
| `major` | The major number reserved by the driver. |
| `baseminor` | The lower bound minor number in the range of minor numbers reserved by the driver. |
| `minorct`   | The count of minor numbers reserved by the driver. |
| `name`  | The name of the driver. |


The highlight of this data structure is how the linked lists are populated. It uses `(major % CHRDEV_MAJOR_HASH_SIZE)` to determine the index of the linked list to which a `struct char_device_struct` instance should be added.

  - When a driver reserves major 10 for 0-20 minor range, its `char_device_struct` goes into `chrdevs[10]`, as `(10 % 255) is 10`.
  - When a driver reserves major 265 for any minor range, its `char_device_struct` also goes into the `chrdevs[10]` linked list as `(265 % 255) is 10`.

A `char_device_struct` is only a record of a range reservation. How is that range used, or whether it is used at all, is not any of its business. It lives until the driver is unloaded, or the driver itself releases it.


## The Anchor Struct

The device number (`dev_t`) and the `file_operations` table pointer are packed into a `struct cdev` instance. It is defined in [*root/include/linux/cdev.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/cdev.h?h=v7.2.12).

```c
struct cdev {
  struct kobject kobj;
  struct module *owner;

  const struct file_operations *ops;
  struct list_head list;

  dev_t dev;
  unsigned int count;
} __randomize_layout;
```
  - *No member is omitted here.*

Below is a description of the relevant fields.

| Field   | Description |
| -----   | ----------- |
| `ops`   | The driver's function pointer table for the entity. |
| `list`  | Linked list tracking all inodes pointing to this device (used to purge them if the device unplugs). |
| `dev`   | The device number. |
| `count` | The number of consecutive minor numbers this `cdev` instance is responsible for handling. |


We have discussed that the anchor is one per entity struct. Then what does `count` imply here?

We have discussed that a resource can have multiple features which might be distinct enough to be represented as separate devices. What about resources that have the same features multiple times? Take a USB Hub, for example.

A USB Hub has multiple identical USB ports. We can simply create one `struct cdev` representing the entire USB Hub and assign each USB port's entity struct a minor number and a demultiplexer function that directs the operations to the correct USB port based on the minor number.

That's the idea behind one cdev managing multiple entity structs.
  - When there one `struct cdev` per composite device, `count` is simply 1 and the device number represents the exact device token.
  - When there is one `struct cdev` for more than one composite device representation, the count of devices is indicated by `count` and the minor number in the device number is the `baseminor` of the minor range.

Make sure you understand this detail well, as it is important to understand `/dev/kvm`.

## Registry of Exposed Entities

`cdev_map` is the character device registry. It is a record of all the entity structures that are exposed to the userspace.

It is a `struct kobj_map` instance, defined in [*root/drivers/base/map.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/drivers/base/map.c?h=v7.2.12). The file also includes the operations defined on a `kobj_map`.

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
  - 2 members in `struct probe` are omitted.

`kobj_map` declares an array of pointers to `struct probe` linked lists. It is initialized on the heap by `kobj_map_init()`. `cdev_map`, which is the pointer to it, is declared on static storage.

| Field   | Description |
| -----   | ----------- |
| `next`  | Points to the next `struct probe` in the linked list. |
| `dev`   | The device number (major and baseminor pair). |
| `range` | The number of consecutive minor numbers this `probe` covers. |
| `get`   | The function pointer used to look up the actual device. *More on this later.* |
| `data`  | Pointer to the actual device data, i.e. `struct cdev` for character devices. |


> *`data` is of type `void*`, which is probably because it was used by both character and block devices.*

Why `range` is a 64-bit unsigned value, when minor numbers are 20-bit only and we have a unsigned 32-bit container? It is discussed later.

`kobj_map` is quite similar to `chrdevs`. Both declare an array of 255 pointers, each pointing to the head of a linked list that are populated using `(major % 255)`.

---

To understand this registry, we have to understand `kobj_map`. There are four operations defined on it. I recommend opening [*root/drivers/base/map.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/drivers/base/map.c?h=v7.2.12) and walk along.

### kobj_map_init()

It is called by `chrdev_init()` in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n671). It allocates a `kobj_map` instance on heap and returns a pointer to it, which is stored in `cdev_map`.

The function allocates a zero-initialized instance of `struct probe` on heap and every every linked list points to it. This is the sentinel probe, responsible to load a driver on demand.

Its device number (dev) is set to 1 and the range is set to `~0UL`.

Let's understand this sentinel probe.

We know that major 0 is reserved. So, the smallest valid major is 1.
  - Since the lower bits of `dev` represents the minor number, when major is 1, `dev` is `1 << 20`. i.e. `1,048,576`. Here, the minor number is 0.
  - Therefore, the smallest possible value of `dev` is 1,048,576. Every valid device number is greater than or equal to 1,048,576.

When the range is set to `~0UL`, it means all 1s.

Every VFS inode will be initialized with a valid `i_rdev`, which will always be greater than or equal to `1,048,576`. Thus, `dev=1` becomes the sentinel node. Because its range is `~0UL`, it will match all the possible minor numbers.

It's highly likely that it doesn't make any sense right now, at least to me. Next we will discuss `kobj_map()`, which will make this clear. We will discuss `base_probe` in `kobj_lookup()`.

### kobj_map()

This function inserts a `struct probe` corresponding to a `struct cdev` in an appropriate linked list.

It is called by `cdev_add()`, defined in [*root/fs/char_dev.c*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/char_dev.c?h=v7.2.12#n466).

The table below lists the arguments this function takes and the actual arguments passed by `cdev_add()`.

| Argument Expected By `kobj_map()` | Argument Provided By `cdev_add()` | Description | 
| ---- | ---- | ---- |
| `struct kobj_map *domain` | `cdev_map` | Pointer to the central registry. |
| `dev_t dev` | `dev` | The device number. |
| `unsigned long range` | `count` | The number of minor numbers this `cdev` covers. |
| `struct module *module` | `NULL` |
| `kobj_probe_t *probe` | `exact_match` | More on this below. |
| `int (*lock)(dev_t, void *)` | `exact_lock` | No need to understand. |
| `void *data` | `p` | Pointer to the `struct cdev` instance. |


It starts by computing `n`. This is the most confusing thing in my understanding.

`MAJOR(dev)` is defined in [root/include/linux/kdev_t.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kdev_t.h?h=v7.2.12#n10).
```c
#define MINORBITS	20
#define MAJOR(dev)	((unsigned int) ((dev) >> MINORBITS))
```

It is calculating the major number corresponding to two inputs. `dev` makes sense, but what does `dev + range - 1` mean? For `MAJOR`, both are treated as device numbers.

  - `dev` becomes `(major << 20) | minor`. So, `dev + range - 1` would be `(major << 20) | (minor + range - 1)`.
  - Therefore, `dev + range - 1` gives us the highest possible device number in the given range.

If a range is small, `MAJOR(dev)` and `MAJOR(dev + range - 1)` will be equal. But, if a range is large enough that it crosses the current major number boundary, then they will be unequal.
  - For example, take major 10 and baseminor 1,048,570. The device number would be: 11534330.
  - If the range is 40, `dev + range - 1` would be 11534376, which corresponds to major 11. So the range is split across two majors, which is what `n` represents.

The thing that is disturbing here is why a driver would choose a range which splits across two majors? I mean, the driver has all the information to prevent it. It has to pass the `baseminor` and the count of minor numbers. It can simply ensure that the range does not cross the major number boundary.

Fine. For some reason, the driver can request a range which splits across two majors. Why does `kobj_map` allows it? Why it doesn't deny that? I understand that the authors/maintainers are smarter and knowledgeable than me. If they have settled on this design, there is some reason behind it and I just want to know that. Simple.

Therefore, `n` represents the number of `struct probe` instances that will be inserted in the linked list.

Since there are only 255 linked lists, a value of `n` greater than 255 is resolved to 255.

For normal cases, this doesn't seem to be bothersome. It will be simply 1.

For some reason, the major number is called `index`, which doesn't make sense.
  - If `index` implies a position in an array, then it has to be used directly to subscript into the array. But `MAJOR(dev)` doesn't correspond to an index on itself.
  - The index is computed as `MAJOR(dev) % 255`, which is what the `for` loop uses as well.

Then we allocate `n` units of `struct probe` on heap. Again, for normal cases, this would be 1. Each probe's members are set as per the values provided by `cdev_add()`.

Next we traverse the `kobj_map` instance to find the correct linked list.

`p` is rewound `n` times as it is proceeded `n` times by the previous for loop so it was pointing one past the array of `struct probe`(s) created by `kmalloc_obj`. As usual, in the normal case, it will be just 1.

In normal cases, it should be pretty much:
```c
struct probe **s = &domain->probes[index % 255];

while (*s && (*s)->range < range)
  s = &(*s)->next;

p->next = *s;
*s = p;
```

It's a classic loop to maintain a sorted linked list. In any case, the new probe is inserted before the sentinel probe.

And it is done.

### kobj_unmap()

It is called by `cdev_unmap()`.

It starts with the same calculation of `n` and extraction of the major number in `index`. In normal cases, the outer `for` loop is a single iteration.

We identify the linked list and traverse it to find the probe we want to remove. That probe that has the matching device number and range is unlinked from the list and a pointer to it is noted in `found`. We break out of the loop and `kfree()` is called to free the memory.

### kobj_lookup()

It is called by `chrdev_open()` every time the VFS inode corresponding to a character device file is opened.

It starts by declaring three variables.
  - Pointers to `struct kobject` and `struct probe`.
  - A variable whose name is a little confusing, `best`, which is initialized to all 1s (`~0UL`).

Now the code is declared before `retry` label. We will explore this soon.

Now we start by identifying the linked list and starting with its first node.

We create three more variables which resemble the `struct probe` fields. Next comes the actual logic that determines whether a `struct probe` is a match to the provided value of `dev`.

```c
if (p->dev > dev || p->dev + p->range - 1 < dev)
  continue;
```
  - As we have discussed in `kobj_map_init()`, a valid value of `dev` is greater than or equal to 1,048,576.
  - Consider this question: "***what has to be true for an input `dev` to match a particular `struct probe`?***"
  - For an input `dev`, it strictly contains a major and a minor number. No baseminor or stuff. The `dev` for a `struct probe`, on the other hand, contains a major number and a baseminor.
  - For an input `dev` to match a `struct probe`, it must be in the range: `[p->dev, p->dev + range -1]`. The condition above, on the other hand, is strictly checking if an input `dev` is outside of this range. Is it?
    - `dev` must be greater than or equal to `p->dev` to fall in its range, not less than it.
    - `dev` must be less than or equal to `p->dev + range -1` to fall in its range, not greater than it.
  - Therefore, this condition implies that if an input `dev` is not in the range of the current probe, move to the next iteration.
  - Suppose the whole linked list is traversed and we are on the sentinel probe now. Does this condition still hold? Let's check.
    - `dev` must be greater than `p->dev` to be in the range. A valid `dev` is a decent non-zero value, while the `p->dev` of a sentinel probe is 1. That means, this condition will be false.
    - `dev` must be less than `p->dev + range -1` to fall in its range. Now evaluate the expression. It is obvious to think that `1 || 2**20` will be `2**20`, and any valid `dev` (except the first one) could be greater than it. However, remember that `p->range`, while representing a 20-bit value, is not in a 20 bit container. It is inside a 64-bit container, with all bits 1. The expression is effectively `p->range < dev`, which is always going to be false because `dev` has the lowest bit set, while `p->range` has all the bits set.
  - Therefore, if this `if` executes, the `probe` is not a match.

For valid probes, the second `if` will always be false. Even if the probe reserves the whole 20-bit space, it will still be magnitudes small than `~0UL`. And the range can not be set more than 20-bits. If it is set so, it is the sentinel probe.

We will get back to the second if block soon. The third one is not interesting for us, so we will leave it.

So, if the first `if` has passed, either have found a matching probe, or the sentinel probe. Either way, we move forward. We extract `owner`, `data` and `probe` in locally reserved variables.

Then we call the `probe` function with device, the index and some `void` data. Check if `kobj` is not `NULL`, and return `kobj`. Otherwise, we jump to `retry` label with `goto` and repeat the same thing.

---

`kobj_probe_t` is defined in [*root/include/linux/kobj_map.h*](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/linux/kobj_map.h?h=v7.2.12).

```c
typedef struct kobject *kobj_probe_t(dev_t, int *, void *);
```

I am more tuned to the asterisk being on the left side. When it is on the right side, it confuses me.
```c
typedef struct kobject* kobj_probe_t(dev_t, int *, void *);
```

`kobj_probe_t` is an alias to a function that takes 3 arguments and returns a pointer to a `struct kobject` instance.
> *It is a function type, basically.*

`kobj_probe_t *probe` declares `probe` as pointer to `kobj_probe_t` function.

---

If we open `char_dev.c`, we can find two functions with `strut kobject*` as their type. Both are fairly simple.
```c
static struct kobject*
exact_match(dev_t dev, int *part, void *data)
{
	struct cdev *p = data;
	return &p->kobj;
}

static struct kobject*
base_probe(dev_t dev, int *part, void *data)
```{
	if (request_module("char-major-%d-%d", MAJOR(dev), MINOR(dev)) > 0)
		/* Make old-style 2.4 aliases work */
		request_module("char-major-%d", MAJOR(dev));

	return NULL;
}
```

When `kobj_map()` is called by `cdev_add()`, it passes `exact_match()` as the `probe` function argument required by `kobj_map()`. Therefore, every non-sentinel `struct probe` has its `probe` function pointer pointing to this `exact_match()` function. For sentinel probes, the `probe` function pointer points to the `base_probe()` function.

If the matched probe is not the sentinel probe, `exact_match` is called and the pointer to the `struct kobject` instance inside the `struct cdev` instance is extracted and returned. A pointer to the `struct cdev` instance associated with the device is stored in `p->data` is passed to it. Remember, `kobj_map` was used by block devices as well, which explains why `data` is of the type `void*`. Later on, `chrdev_open()` operates on it, which we will discuss shortly.

If it was the sentinel probe, then `base_probe` is called, which calls `request_module()`.

You might wonder what is `*index`. Both the probe functions expect itt and none of it actually use it. So I don't know what's the point of it. Let's ignore that for now.

In case of the sentinel probe, `request_module()` is called, which initiates the process of loading the relevant kernel module. We don't have to understand how it does it.

`request_module()` can succeed, or fail. Regardless of that, `NULL` is returned to indicate the sentinel probe has tried loading the module and we can go retry the lookup.

Loading a module doesn't only means loading it in the memory. It has to be initialized. When the module initializes itself, it sets up the relevant device representations in memory and updated `cdev_map`. If the module was loaded successfully and no error occurred while updating the `cdev_map`, the entry we were looking for is now present in the `cdev_map`. And `kobj_lookup()` will now succeed, so a retry is triggered with the help of `goto`.

This time, when the fn reaches the second if block, it will fail it, regardless of the module was loaded or not. How?
  - `best` was initialized with `~0UL` and it was reduced by 1 in the previous attempt. If module loading succeeded, the current probe is a non-sentinel probe. Even if all the 20 bits of the range are set, it is still magnitudes smaller than `~0UL`.
  - If module loading failed, p->range would be `~0UL` as it is the sentinel node, and subtracting one would make it the same as `best`, which indicates that we have already tried module loading, which has failed, so exit now.

That's how a valid probe is searched. Now let's read char_dev.c. There are lots of them, which is obvious as they represent the whole lifecycle of it, but we don't need that much depth.

----

### cdev_init()

It takes a pointer to the `struct cdev` in the composite device struct. It iniatlizes all the members to zero.
  - Initializes the inode list head.
  - Initializes the kobject.
  - Sets its file pointer to the table of file operations passed by the driver.

### cdev_alloc()

We know that `struct cdev` could be embedded directly in the composite device struct, or could be allocated on heap when a case requires it. This function is used for that purpose.
> *We will see where it is used later.*

It allocates one on heap (`kzalloc_obj`, so zero-initialized), initializes its list head and kobject, and returns a pointer to it.

### chrdev_open()

In [root/fs/inode.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/inode.c?h=v7.2.12#n2679), there is a function called `init_special_inode`.
  - It runs whenever a VFS inode is created for a device file.
  - It takes an inode and sets the file_operations table pointer. On line 2684, it sets it to `&def_chr_ops` for character devices.

Therefore, all the VFS inodes corresponding to a character device have their `file_operations` table set to `&def_chr_ops` initially, which is defined in char_dev.c.
```c
const struct file_operations def_chr_fops = {
	.open = chrdev_open,
	.llseek = noop_llseek,
};
```
  - Don't worry about `.llseek`.

Whenever a character device file is opened using the `open()` syscall, the control eventually reaches `def_chr_ops.open()`, which resolves to `chrdev_open()`.
> *We will talk about this flow in detail later.*

That's how `chrdev_open()` receives the `struct file` and `struct inode` pointers.

It calls `kobj_lookup()` with `inode->i_rdev` as the device number. As discussed,
  - if the `cdev` representation is already registered with the `cdev_map`, a pointer to the `kobject` instance inside it is returned.
  - if the `cdev` representation is not registered yet, `kobj_lookup()` tries to load the corresponding kernel module and get the device registered with it. If succeeded, the expected `kobject` pointer is returned, otherwise, `NULL`.

If `kobj_lookup()` returns `NULL`, `-ENXIO` is returned, which means no such device or address ([root/include/uapi/asm-generic/errno-base.h](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/include/uapi/asm-generic/errno-base.h?h=v7.2.12#n10)).

If not null, `container_of()` is used to find the `struct cdev` instance. This pointer is cached in `inode->i_cdev` so that successive operations don't have to undergo lookup.

Next it extracts the actual `file_operations` table associated with this character device and assign that pointer to the `struct file` instance's `f_op`.

If the driver's provided file pointer table has an entry for the `open()` fn, it is called. It is not mandatory, but many drivers provide it. Two possible reasons are:
  1. When a `cdev` represents multiple devices, the `open()` resolves the actual device associated with the minor, as the cdev only represents the range record here. That function further updates the file operations table pointer and attaches driver specific state to the `struct file` instance.
  2. If the driver involves per instance data, that needs to be attached to the file instance, and the open() does that.

That's `chrdev_open()` for you.

----

We can notice that everything here is structured around `struct kobject`. When both char devices and block devices used `kobj_map`, `struct kobject` acted as a stable anchor inside a struct which is not known to `kobj_map`.

# Miscellaneous Devices

If a driver wish to define only one device for the userspace accessibility, they would have to claim one major and one minor. This thing happening on a large scale would pollute the cdev_map, slowing down lookups, among other things that I would love to know.

Then there are devices which offer the same feature multiple times.

Earlier, major numbers were scarce (255 only). For every device register, you need a major before you get a minor.

For these reasons, miscellaneous devices were introduced. The miscellaneous subsystem reserves a fixed major number, i.e. 10, and any driver can hook into it and request a minor number for their device.

As per the rule, the miscellaneous subsystem gets a cdev, and the devices that hook into it don't. Instead of `struct cdev`, they get a `struct miscdevice`, which is strictly for one device. No range drama. The misc subsystem ensures connecting the device with the userspace.

The virtualization machine extensions, which are exported as KVM, also use the miscellaneous subsystem. Remember (10/232) in the output of `file`? That's the identity of the `/dev/kvm` character device file, i.e. major 10 and minor 232.

```bash
$ file /dev/kvm                               
/dev/kvm: character special (10/232)
```

The whole subsystem is defined in two files: [root/drivers/char/misc.c]() and [root/include/linux/miscdevice.h]().

## misc_init()

It claims the major number 10 for the misc subsystem by registering a cdev for it. 

The highlight of this is `&misc_ops`, which is passed in place of the `file_operations` table for this character device.

```c
static const struct file_operations misc_fops = {
	.owner   = THIS_MODULE,
	.open    = misc_open,
	.llseek  = noop_llseek,
};
```

It defines `misc_open` as the `open` function. We will explore it soon.

## misc_register()

It is used to register a device in the miscellaneous subsystem.

The miscellaneous subsystem allows a driver to request a minor number in two ways.
  1. A fixed minor.
  2. A dynamically chosen minor.

Thr driver creates a `miscdevice` struct.
```c
struct miscdevice {
  int minor;
  const char *name;
  const struct file_operations *fops;
  struct list_head list;
  struct device *parent;
  struct device *this_device;
  const struct attribute_group **groups;
  const char *nodename;
  umode_t mode;
};
```

If the minor is set with a number less than 255, it's a fixed minor number request. If the minor is set to 255, it is a dynamic minor request.

The function starts by evaluating what type of request it is.

If the minor is set to anything else, i.e. `>255`, the request is rejected. Otherwise, the process of minor number allocation is started.

If it is a dynamic minor request, `misc_minor_alloc()` is called directly to find and allocate a free minor number.

If it is a fixed minor request, the driver traverses `misc_list`, a doubly linked list of all the registered miscellaneous devices to check if the request minor number is free. If it is, `misc_minor_alloc()` is called to allocate it.

If allocation was successful, the registration is added into `misc_list`.

## misc_open()

It starts by extracting the minor number from `inode->i_rdev`.

It traverses the `misc_list` linked list and find the node that matches with the minor number in the inode.

If a match is found, the pointer to the `struct miscdevice` is cached in `c` and the pointer to the `file_operations` table is extracted from it and cached into `new_ops`.

If it is a fixed minor (i.e. `<255`) and `new_ops` is `NULL`, the driver associated with the `miscdevice` is not in the memory yet. So the module is loaded dynamically with `request_module()` and the list is traversed again to find the miscdevice pointer and the file operations table. If it has failed, we return "No such device or address".

The `miscdevice` is attached to the `struct file` instances `private_data` field. Why thought? And the `file_operations` table, which was oreviously for the misc system, is replaced by the driver's table. If the driver defines it's own `open()`, it is executed, otherwise returned.

That's the miscellaneous subsystem.

## ioctl(): Input/Output Control System Call

The driver exists in the kernel space, hence the functions it defines also exist there. These functions are accessed by a userspace application.

Userspace apps rely on system calls to transition to ring 0. That means, we need the same syscall mechanism to access these driver functions. If every entrypoint function in a driver is defined as a system call, that will pollute the system call table (Linux ABI), but we need the same mechanism.

Basically, we need a method to define custom system calls, such that
  1. the core system calls table remains untouched,
  2. access to arbitrary entrypoint functions inside a driver can be provided as system calls,
  3. no central registry of these "custom system calls" is maintained.
  4. these custom system calls have a transient existence, where they exist as long as the provider exist (driver is in memory) and they vanish once the driver is unloaded from memory.

To achieve this, the kernel has created a system call whose only purpose is to allow a driver to export its entrypoint functions as system calls.

This system call is `ioctl()`. It stands for "***Input/Output Control***".

It is defined in [root/fs/ioctl.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/fs/ioctl.c?h=v7.2.12).

We know that every driver defines a `file_operations` table, which contains pointers to all the functions it wants to export.

Let's look at [root/virt/kvm/kvm_main.c](https://git.kernel.org/pub/scm/linux/kernel/git/stable/linux.git/tree/virt/kvm/kvm_main.c?h=v7.2.12).

Search for "struct file_operations". We can find 9 occurrences of it, 8 of which are for actual pointer tables, of which, four are relevant to us.
```c
static struct file_operations kvm_vcpu_fops = {
	.release        = kvm_vcpu_release,
	.unlocked_ioctl = kvm_vcpu_ioctl,
	.mmap           = kvm_vcpu_mmap,
	.llseek		= noop_llseek,
	KVM_COMPAT(kvm_vcpu_compat_ioctl),
};

static struct file_operations kvm_device_fops = {
	.unlocked_ioctl = kvm_device_ioctl,
	.release = kvm_device_release,
	KVM_COMPAT(kvm_device_ioctl),
	.mmap = kvm_device_mmap,
};

static struct file_operations kvm_vm_fops = {
	.release        = kvm_vm_release,
	.unlocked_ioctl = kvm_vm_ioctl,
	.llseek		= noop_llseek,
	KVM_COMPAT(kvm_vm_compat_ioctl),
};

static struct file_operations kvm_chardev_ops = {
	.unlocked_ioctl = kvm_dev_ioctl,
	.llseek		= noop_llseek,
	KVM_COMPAT(kvm_dev_ioctl),
};
```

`kvm_chardev_ops` is registered with `struct miscdevice` instance corresponding to the character device file `/dev/kvm`. It handles system-wide capabilities. Check line 5586.
```c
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

Remember the `open()` function in `struct cdev` instance that manages multiple devices (minors)? It basically is a switch case that traverses a list and finds the appropriate `file_operations` table.

Similarly, `unlocked_ioctl` is a function pointer to a function that takes the ioctl code and argument and resolves it to the intended driver function.

That's how you define custom system calls.

# Anonymous FS

If you have already explored an elementary `kvm` guide, you'd know that there are three file descriptors involved here. This is an excerpt from a very famous guide, called [kvm-hello-world](https://github.com/dpw/kvm-hello-world/blob/master/kvm-hello-world.c).

```c
struct vm {
  int sys_fd;
  int fd;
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
  - One fd for `/dev/kvm`.
  - One fd for the `vm`.
  - One fd for the `vcpu`.

If you recall our understanding of the VFS, we know that a file descriptor is just an index into the file descriptor table, which contains pointers to `struct file` instances. Each `struct file` instance is associated with a `struct inode` instance.

We are receiving `fd`s here, so it is natural to ask which `struct file` instances they are associated with.
  - `vm->sys_fd` corresponds to the `struct file` instance of the VFS inode associated with `/dev/kvm`.
  - What does `vm->fd` and `vcpu->fd` correspond to?

They belong to an anonymous VFS inode. Let's understand them.

---

Physical devices and silicon capabilities are a piece of hardware. But in-memory resources, or virtual devices, have no hardware backing them.
> *Remember, the driver only represents the operations defined on the files, not the resource itself.*


There is a filesystem, called the anonymous filesystem, or `anon_inodefds`, which is a pseudo filesystem. It is completely invisible to the userspace. It is never mounted anywhere. It is defined in [root/fs/anon_inode.c]().

This filesystem only consists of one inode allocated by `anon_inode_init()` during boot. Whenever a subsystem requires a file descriptor to a resource that has no physical backing, it asks this inode to return a fd to it using `anon_inode_getfile()`.

You may ask, "who deals with the `file_operations` table drama?" It is literally passed to `anon_inode_getfile()` as an argument, so as driver's private data. It is literally assigned and that's it.

```c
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

`alloc_file_pseudo()` is define in [root/fs/file_table.c](). It calls `alloc_file()`,  which calls `file_init_path()`, which initializes this `struct file` instances f_op to the pointer passed by the caller.

That's it. The whole drama is resolved instantly.
