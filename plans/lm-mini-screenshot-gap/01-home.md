# Home: chats, groups, and the persona strip

Images: 0191, 0192, 0193, 0314, 0315, 0316, 0317.

## What the screenshots show

The home surface is one list with a pill at the top left: **Chats** | **Groups**. On the right: a folder icon, an overflow (**…**), and a gear. There is no screen title.

**Chats** (0191) is a vertical list of conversations. Each row is:

- a circular avatar (in this capture, a yellow disc with a dark bird, or a photo when the persona has one),
- a title (Eniqwern, New Chat, “Checking In With ENI”, “Spaghetti Date Tonight”),
- a one-line preview,
- a date in day/month/year, right aligned,
- a per-row overflow.

A bottom-right fab is a purple speech bubble labeled **Chat**. A sheet handle sits above the list.

**Groups** (0192) replaces the rows with an empty state: a three-person icon, **No group chats yet**, and “Start a multi-persona conversation to chat with several AIs together.” A button reads **+ New Group Chat**. The fab label changes to **Group** and the icon becomes a person-plus.

Pulling the list down (0193) reveals a horizontal persona strip above the chats: the **Mini** photo, then **New Persona** (person-plus). The chat list is unchanged underneath. This is a peek at people, not a separate Personas screen.

The overflow on the chat list (0314) is a small menu, not a sheet:

- **Search**
- **Select**
- **Arena mode**
- **New Group Chat**

**Search** (0315) replaces the header with a field, placeholder **Search conversations…**, and a clear button. The list stays visible and filters as the person types. The keyboard is up. The Chat fab remains.

**Select** (0316, 0317) replaces the header with **N selected**, a close button, and three actions: select-all (grid icon), move to a folder, and trash. Each row gains a checkbox on the left. Selected rows are filled purple. The count in 0317 is **7 selected**. The keyboard from the previous search is still up in both shots, which is a capture accident worth not copying: entering Select should dismiss the keyboard.

## What this app already does

History is a **Recent / Archived** control, a search field that is always on the screen, avatars when a conversation has one, a date, and a per-row menu to archive or delete, with undo. Folders live in Library, reached from this screen. Group rooms are a different panel, not a tab of this list.

So the person can find, archive, and delete chats. They cannot, from this list, switch to groups, start a chat with one tap on a labeled fab, peek their personas, multi-select, or open Arena.

## Felt experience

Home should feel like the people they talk to, sitting in one place. Chats and groups are two piles of the same life, not two products. A new conversation is the obvious button. Their characters are one pull away.

## Friction

Recent versus Archived answers “what did I file away,” which is a librarian’s question. The reference answers “who am I talking to, and do I want a group.” Search, select, and new-group are hidden until the overflow, but once chosen they take over the header so the mode is unmistakable. This app leaves search permanently in the header and never offers a multi-select mode at all.

## Human cost

They keep a mental map of which panel holds groups, which holds folders, and which holds the archive. Starting the thing they came for — a new chat, or a chat with Mini — takes a hunt. Cleaning up seven old “New Chat” rows means seven separate menus.

## The experience to build

- One home list with **Chats** and **Groups**. The empty group state uses the reference’s explanation and a **New Group Chat** action. The fab follows the tab: **Chat** or **Group**.
- Keep Recent/Archived, but as a filter inside Chats (or inside the overflow), not as the identity of the screen. Folders stay. The folder icon on the home bar opens them.
- Pulling down, or a dedicated affordance with the same result, shows a persona strip: each saved persona, then **New Persona**. Tapping a persona opens that persona’s stage (file 02), not a settings form.
- Overflow: **Search**, **Select**, **Arena**, **New Group Chat**. Search is a focused field that filters titles and previews and goes away when cleared. Select is a mode with a count, select-all, move-to-folder, and delete, and it dismisses the keyboard. Delete still confirms, and archive remains available so Select is not the only way to tidy.
- Rows keep avatar, title, preview, and a human date. Per-row overflow stays for rename, archive, and delete without entering Select.
- Group rows use a group mark when they have no shared picture, and they open the group thread.

## Success criteria

- From a cold open, a person sees their chats, switches to groups, and understands the empty state without opening settings.
- They start a solo chat from the fab, and a group from the group fab or the overflow, in one tap.
- They pull the persona strip and open Mini, or create a persona, without visiting a library screen first.
- They select several chats, move them to a folder or delete them, and land back on a normal list with the keyboard down.
- Search matches a preview line such as a place name and returns to the full list when cleared.
- Archived chats are still recoverable. Select does not become the only cleanup path.
