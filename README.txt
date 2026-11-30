ENTITE — THE COUNCIL / DEAD CHANNEL

Run the shared chat server from this folder:
  npm start

Then on the host computer open:
  http://localhost:8765

For people on the same Wi-Fi/LAN, share the host computer's LAN address with port 8765, e.g. http://192.168.x.x:8765. The server must stay running while people chat. Network/firewall rules may need to allow incoming connections on port 8765.

HOW IT WORKS
- Choosing a council card opens its matching shared chat channel.
- New visitors receive the next available name: Entite 1, Entite 2, and so on. The name and profile persist on that browser/device if they return.
- Messages appear for everyone in the same channel. The right panel lists online members; click a name to view their profile.
- MY PROFILE lets each visitor set a short role and introduction visible to the room.
- Image uploads are converted in the browser into small, dark ASCII art before they are sent.
- Server data is saved in .entite-chat-data.json beside server.js. Back it up to retain names, profiles and messages.
- Six channels use the existing art files in "the card". Keep that folder name unchanged.

SAFETY / LIMITS
This is an unauthenticated prototype intended for a trusted local network. Anyone who can reach the server can join, read/post messages and edit the profile associated with their browser ID. Do not expose port 8765 to the public internet or use it for private conversations. Real public deployment needs accounts, moderation, rate limits, HTTPS and stronger storage.

TESTS
  npm test
