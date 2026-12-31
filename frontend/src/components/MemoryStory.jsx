import { useEffect, useRef, useState } from "react";
import { Bold, Italic, List, Underline } from "lucide-react";

const formats = [
  ["bold", "Bold", <Bold size={17} />],
  ["italic", "Italic", <Italic size={17} />],
  ["underline", "Underline", <Underline size={17} />],
  ["insertUnorderedList", "Bulleted list", <List size={17} />]
];

const activeFormats = ()=>formats.filter(([name])=>document.queryCommandState(name)).map(([name])=>name);

export default function MemoryStory({editorRef, initialContent, disabled}){
  const range = useRef(null);
  const [active, setActive] = useState([]);

  useEffect(()=>{
    editorRef.current.innerHTML = initialContent;
    const rememberSelection = ()=>{
      const selection = window.getSelection();
      if(!selection?.rangeCount || !editorRef.current?.contains(selection.getRangeAt(0).commonAncestorContainer)){ return; }
      range.current = selection.getRangeAt(0).cloneRange();
      setActive(activeFormats());
    };
    document.addEventListener("selectionchange", rememberSelection);
    return ()=>document.removeEventListener("selectionchange", rememberSelection);
  }, [editorRef, initialContent]);

  const format = command=>{
    const selection = window.getSelection();
    const saved = range.current;
    editorRef.current.focus();
    if(saved && editorRef.current.contains(saved.commonAncestorContainer)){
      selection.removeAllRanges();
      selection.addRange(saved);
    }
    // Use the editor's undo stack for formatting and keyboard shortcuts alike.
    document.execCommand(command, false);
    setActive(activeFormats());
  };

  return (
    <div className="composer-field story-field">
      <label id="memory-story-label" onClick={()=>editorRef.current.focus()}>Story <small>Optional</small></label>
      <div className="story-box">
        <div ref={editorRef} role="textbox" aria-multiline="true" aria-labelledby="memory-story-label"
          className="story-text" contentEditable={!disabled} data-placeholder="What do you want to remember?"
          onBlur={event=>{
            if(!event.currentTarget.textContent.trim()){
              event.currentTarget.replaceChildren();
              range.current = null;
              setActive([]);
            }
          }} />
        <div className="story-tools" role="group" aria-label="Format story">
          {formats.map(([command, label, icon])=>(
            <button type="button" key={command} title={label} aria-label={label}
              aria-pressed={active.includes(command)} onMouseDown={event=>event.preventDefault()}
              onClick={()=>format(command)}>{icon}</button>
          ))}
        </div>
      </div>
    </div>
  );
}
