import React from "react";
import { Still } from "remotion";
import { CrocL, CrocPeek, CrocProfile, CrocTop } from "./Crocs";

const S = 1024;
export const Root: React.FC = () => (
  <>
    <Still id="croc-l" component={CrocL} width={S} height={S} />
    <Still id="croc-profile" component={CrocProfile} width={S} height={S} />
    <Still id="croc-peek" component={CrocPeek} width={S} height={S} />
    <Still id="croc-top" component={CrocTop} width={S} height={S} />
  </>
);
