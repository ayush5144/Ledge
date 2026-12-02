// The local graph and the graph view actually draw, and frontmatter shows as Properties.
s().openNote("Second Brain.md"); await wait(2200);
check("local graph draws", painted(".local-graph canvas") > 1000, painted(".local-graph canvas"));
check("frontmatter shows as Properties", document.querySelector(".cm-properties"));
s().toggleGraph(); await wait(2500);
check("graph view draws", painted(".graph-view canvas") > 1000, painted(".graph-view canvas"));
s().toggleGraph(); await wait(200);
return report();
