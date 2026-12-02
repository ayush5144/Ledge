// Remotion stills for the Ledge icon and logo (the peeking crocodile).
// Render (from any Remotion 4 project folder, copying this folder in first):
//   npx remotion still <this folder>/index.ts icon icon.png
//   npx remotion still <this folder>/index.ts logo logo.png
import React from "react";
import { Still } from "remotion";
import { CrocPeek } from "./Crocs";
import { MarkContext } from "./kit";
import { WordCroc, WordDG, WordDGCut, WordShelf } from "./Wordmarks";
import { LedgeBooks, LedgeCroc, LedgeHanging, LedgeSpecs } from "./Ledges";

const Logo: React.FC = () => (
  <MarkContext.Provider value>
    <CrocPeek />
  </MarkContext.Provider>
);

export const Root: React.FC = () => (
  <>
    <Still id="icon" component={CrocPeek} width={1024} height={1024} />
    <Still id="logo" component={Logo} width={1024} height={1024} />
    <Still id="ledge-specs" component={LedgeSpecs} width={1024} height={1024} />
    <Still id="ledge-hanging" component={LedgeHanging} width={1024} height={1024} />
    <Still id="ledge-books" component={LedgeBooks} width={1024} height={1024} />
    <Still id="ledge-croc" component={LedgeCroc} width={1024} height={1024} />
    <Still id="wm-dg" component={WordDG} width={1400} height={560} />
    <Still id="wm-croc" component={WordCroc} width={1400} height={560} />
    <Still id="wm-shelf" component={WordShelf} width={1400} height={560} />
    <Still id="wm-dg-cut" component={WordDGCut} width={1400} height={560} />
  </>
);
