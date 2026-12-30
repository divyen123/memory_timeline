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
            createElement(Route, {path:"/welcome", element:createElement("h1", null, "Welcome")}),
            createElement(Route, {path:"/about", element:createElement("h1", null, "About")})
          )
        )
      ));
    }
    assert.doesNotMatch(render("checking", "/timeline"), /private-photo/);
    assert.doesNotMatch(render("locked", "/timeline"), /private-photo/);
    assert.match(render("locked", "/welcome"), /Welcome/);
    assert.match(render("locked", "/about", {fromStartup:true}), /About/);
    assert.equal(privateRenders, 0);
    assert.match(render("open", "/timeline"), /private-photo/);
    assert.equal(privateRenders, 1);
  }finally{
    await server.close();
  }
});
