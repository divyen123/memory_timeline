import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";

test("the startup gate never renders private content before entry", async ()=>{
  const server = await createServer({server:{middlewareMode:true}, appType:"custom"});
  try{
    const {default:StartupGate} = await server.ssrLoadModule("/src/components/StartupGate.jsx");
    const {default:StartupScreen} = await server.ssrLoadModule("/src/pages/StartupScreen.jsx");
    const {default:About} = await server.ssrLoadModule("/src/pages/About.jsx");
    let privateRenders = 0;
    function PrivateContent(){
      privateRenders++;
      return createElement("img", {src:"/private-photo", alt:"Private"});
    }
    function render(status, path, state){
      return renderToStaticMarkup(createElement(MemoryRouter, {initialEntries:[{pathname:path, state}]},
        createElement(Routes, null,
          createElement(Route, {element:createElement(StartupGate, {status})},
            createElement(Route, {path:"/timeline", element:createElement(PrivateContent)}),
            createElement(Route, {path:"/welcome", element:createElement(StartupScreen)}),
            createElement(Route, {path:"/about", element:createElement(About)})
          )
        )
      ));
    }
    assert.doesNotMatch(render("checking", "/timeline"), /private-photo/);
    assert.doesNotMatch(render("locked", "/timeline"), /private-photo/);
    const welcome = render("locked", "/welcome");
    assert.match(welcome, /Memory .*Timeline/);
    assert.match(welcome, /View memories/);
    assert.match(welcome, /About/);
    assert.doesNotMatch(welcome, /<img|memory-timeline-icon/);
    const about = render("locked", "/about", {fromStartup:true});
    assert.match(about, /Sample memories/);
    assert.match(about, /href="\/welcome"/);
    assert.doesNotMatch(about, /href="\/timeline"|private-photo/);
    assert.match(render("open", "/about"), /href="\/timeline"/);
    assert.equal(privateRenders, 0);
    assert.match(render("open", "/timeline"), /private-photo/);
    assert.equal(privateRenders, 1);
  }finally{
    await server.close();
  }
});
