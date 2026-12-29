import { AlbumDialog } from "./AlbumDialog";

const shortcuts = [
  ["N", "Add a memory"], ["/", "Search on the home timeline"],
  ["V", "Cycle views on the timeline or Hidden Images"], ["S", "Toggle selection on the timeline or Hidden Images"],
  ["P", "Toggle privacy mode on the home timeline"],
  ["Ctrl / Cmd + A", "Select all loaded memories in selection mode"], ["Enter", "Open the focused memory"],
  ["I", "Show info for the focused memory"], ["U", "Confirm unhide for selected or focused hidden images"],
  ["Delete", "Request deletion for selected or focused memories"], ["Shift + F10", "Open the focused memory’s menu"],
  ["← / →", "Previous or next image in a preview"], ["Esc", "Close a popup or exit selection"],
  ["G, then H", "Go to the home timeline"], ["?", "Show keyboard shortcuts"]
];

export default function KeyboardShortcutsDialog({onClose}){
  return <AlbumDialog title="Keyboard shortcuts" onClose={onClose} className="keyboard-shortcuts-dialog">
    <p>Shortcuts are available when you are outside a text field.</p>
    <dl className="timeline-info-list">
      {shortcuts.map(([key, action])=><div key={key}><dt>{action}</dt><dd><kbd>{key}</kbd></dd></div>)}
    </dl>
    <div className="album-dialog-actions"><button type="button" data-modal-close onClick={onClose}>Done</button></div>
  </AlbumDialog>;
}
