// Let paths and identifiers in table cells wrap only after separators (/ _ -),
// so a path like .github/copilot-instructions.md never breaks mid-word.
document$.subscribe(function () {
  document.querySelectorAll(".md-typeset table:not([class]) td code").forEach(function (code) {
    if (code.dataset.wrapped || code.children.length) return;
    var text = code.textContent;
    code.textContent = "";
    text.split(/(?<=[\/_\-])/).forEach(function (part, i) {
      if (i) code.appendChild(document.createElement("wbr"));
      code.appendChild(document.createTextNode(part));
    });
    code.dataset.wrapped = "1";
  });
});
