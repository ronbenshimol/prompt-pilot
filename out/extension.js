"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
let panel;
function activate(context) {
    context.subscriptions.push(vscode.commands.registerCommand('contextPrompt.open', () => {
        if (panel) {
            panel.reveal(vscode.ViewColumn.Beside);
            return;
        }
        panel = vscode.window.createWebviewPanel('contextPrompt', 'Context Prompt Builder', vscode.ViewColumn.Beside, {
            enableScripts: true,
            retainContextWhenHidden: true,
        });
        panel.webview.html = getWebviewHtml(panel.webview, context);
        panel.onDidDispose(() => {
            panel = undefined;
        });
        panel.webview.onDidReceiveMessage(msg => {
            switch (msg.type) {
                case 'copyToClipboard':
                    vscode.env.clipboard.writeText(msg.text);
                    vscode.window.showInformationMessage('Prompt copied to clipboard');
                    break;
            }
        });
    }), vscode.commands.registerCommand('contextPrompt.addFileFromExplorer', async (uri) => {
        await ensurePanelOpen(context);
        await addFileUriToPanel(uri);
    }), vscode.commands.registerCommand('contextPrompt.addSelection', async () => {
        await ensurePanelOpen(context);
        await addSelectionToPanel();
    }));
    async function ensurePanelOpen(ctx) {
        if (!panel) {
            await vscode.commands.executeCommand('contextPrompt.open');
        }
    }
    async function addFileUriToPanel(uri) {
        if (!panel)
            return;
        try {
            const data = await vscode.workspace.fs.readFile(uri);
            const content = Buffer.from(data).toString('utf8');
            const name = vscode.workspace.asRelativePath(uri);
            const ext = path.extname(uri.fsPath).replace('.', '') || 'txt';
            panel.webview.postMessage({
                type: 'addItem',
                payload: {
                    type: 'file',
                    name,
                    ext,
                    content,
                },
                autoAppend: true,
            });
        }
        catch (err) {
            vscode.window.showErrorMessage('Failed to read file: ' + String(err));
        }
    }
    async function addSelectionToPanel() {
        if (!panel)
            return;
        // Add small delay to ensure webview is fully ready
        await new Promise(resolve => setTimeout(resolve, 50));
        const editor = vscode.window.activeTextEditor;
        if (!editor)
            return;
        const selectionText = editor.document.getText(editor.selection);
        if (!selectionText.trim())
            return;
        const langId = editor.document.languageId;
        const name = `${path.basename(editor.document.fileName)}: selection`;
        panel.webview.postMessage({
            type: 'addItem',
            payload: {
                type: 'snippet',
                name,
                ext: langId,
                content: selectionText,
            },
            autoAppend: true,
        });
    }
}
function deactivate() {
    // nothing to clean up
}
function getWebviewHtml(webview, context) {
    const mediaPath = vscode.Uri.joinPath(context.extensionUri, 'media');
    const htmlPath = vscode.Uri.joinPath(mediaPath, 'webview.html');
    const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaPath, 'webview.css'));
    const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaPath, 'webview.js'));
    const html = fs.readFileSync(htmlPath.fsPath, 'utf8');
    return html.replace('{{styleUri}}', styleUri.toString()).replace('{{scriptUri}}', scriptUri.toString());
}
//# sourceMappingURL=extension.js.map