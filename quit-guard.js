// ponytail: blocks graceful quit only (Cmd+Q / Dock / app.quit). Force Quit and kill -9 still work.
function createQuitGuard() {
  let allowed = false;
  return {
    allow() {
      allowed = true;
    },
    interceptBeforeQuit(event) {
      if (allowed) {
        return;
      }
      event.preventDefault();
    },
  };
}

const shared = createQuitGuard();

module.exports = {
  createQuitGuard,
  allowQuit: () => shared.allow(),
  interceptBeforeQuit: (event) => shared.interceptBeforeQuit(event),
};
