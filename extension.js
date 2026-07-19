"use strict";
const vscode = require("vscode");
const path = require("path");
const fs = require("fs");
const KW = require("./tnav-data.json");
const SEL = { language: "tnav" };
const INCLUDE_KW = /\b(INCLUDE|GDFILE|IMPORT|USERFILE)\b\s*'([^']+)'/gi;

function md(word, info) {
  const m = new vscode.MarkdownString();
  m.appendMarkdown(`**${word}**  \u2014  ${info.label}\n\n`);
  if (info.desc) m.appendMarkdown(info.desc);
  if (info.snip) m.appendMarkdown("\n\n_\u53ef\u56de\u8f66\u5feb\u901f\u63d2\u5165\u6a21\u677f_");
  return m;
}

function findKeyword(doc, pos) {
  for (let ln = pos.line; ln >= 0 && ln > pos.line - 80; ln--) {
    let text = doc.lineAt(ln).text.replace(/(--|\/\/).*$/, "").trim();
    if (!text) continue;
    const first = (text.split(/\s+/)[0] || "").toUpperCase();
    if (KW[first]) return first;
    if (ln < pos.line && text === "/") return null;
  }
  return null;
}

function activate(context) {
  // 悬停 —— 零括号
  context.subscriptions.push(vscode.languages.registerHoverProvider(SEL, {
    provideHover(doc, pos) {
      const range = doc.getWordRangeAtPosition(pos, /[A-Za-z_][A-Za-z0-9_]*/);
      if (!range) return;
      const word = doc.getText(range).toUpperCase();
      if (KW[word]) return new vscode.Hover(md(word, KW[word]), range);
    }
  }));

  // 补全 + 快速插入模板
  context.subscriptions.push(vscode.languages.registerCompletionItemProvider(SEL, {
    provideCompletionItems() {
      return Object.keys(KW).map(w => {
        const info = KW[w];
        const kind = info.snip ? vscode.CompletionItemKind.Snippet
                               : vscode.CompletionItemKind.Keyword;
        const it = new vscode.CompletionItem(w, kind);
        it.detail = info.label + (info.snip ? "  \u2022 \u63d2\u5165\u6a21\u677f" : "");
        if (info.desc) it.documentation = md(w, info);
        if (info.snip) it.insertText = new vscode.SnippetString(info.snip);
        return it;
      });
    }
  }));

  // 用法提示 —— 空格触发(非括号),或 Ctrl+Shift+Space
  context.subscriptions.push(vscode.languages.registerSignatureHelpProvider(SEL, {
    provideSignatureHelp(doc, pos) {
      const kw = findKeyword(doc, pos);
      if (!kw || !KW[kw] || !KW[kw].desc) return null;
      const sig = new vscode.SignatureInformation(kw + " \u7528\u6cd5", md(kw, KW[kw]));
      sig.parameters = [];
      const help = new vscode.SignatureHelp();
      help.signatures = [sig]; help.activeSignature = 0; help.activeParameter = 0;
      return help;
    }
  }, " ", "\t"));

  // INCLUDE / GDFILE / IMPORT / USERFILE 后的路径 → 可 Ctrl+点击打开
  context.subscriptions.push(vscode.languages.registerDocumentLinkProvider(SEL, {
    provideDocumentLinks(doc) {
      const text = doc.getText();
      const links = [];
      let m;
      INCLUDE_KW.lastIndex = 0;
      while ((m = INCLUDE_KW.exec(text)) !== null) {
        const rel = m[2];
        const startOff = m.index + m[0].length - 1 - rel.length;
        const range = new vscode.Range(doc.positionAt(startOff),
                                       doc.positionAt(startOff + rel.length));
        const base = path.dirname(doc.uri.fsPath);
        let abs = path.resolve(base, rel);
        if (!fs.existsSync(abs)) {
          const alt = path.resolve(base, "..", rel);   // 再往上一级找一次
          if (fs.existsSync(alt)) abs = alt;
        }
        const link = new vscode.DocumentLink(range, vscode.Uri.file(abs));
        link.tooltip = "\u6253\u5f00: " + rel;
        links.push(link);
      }
      return links;
    }
  }));
}
function deactivate() {}
module.exports = { activate, deactivate };
