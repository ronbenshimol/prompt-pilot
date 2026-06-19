import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

let panel: vscode.WebviewPanel | undefined;

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand('contextPrompt.open', () => {
      if (panel) {
        panel.reveal(vscode.ViewColumn.Beside);
        return;
      }

      panel = vscode.window.createWebviewPanel(
        'contextPrompt',
        'Context Prompt Builder',
        vscode.ViewColumn.Beside,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
        }
      );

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
    }),

    vscode.commands.registerCommand(
      'contextPrompt.addFileFromExplorer',
      async (uri: vscode.Uri) => {
        await ensurePanelOpen(context);
        await addFileUriToPanel(uri);
      }
    ),

    vscode.commands.registerCommand('contextPrompt.addSelection', async () => {
      await ensurePanelOpen(context);
      await addSelectionToPanel();
    })
  );

  async function ensurePanelOpen(ctx: vscode.ExtensionContext) {
    if (!panel) {
      await vscode.commands.executeCommand('contextPrompt.open');
    }
  }

  async function addFileUriToPanel(uri: vscode.Uri) {
    if (!panel) return;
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
    } catch (err) {
      vscode.window.showErrorMessage('Failed to read file: ' + String(err));
    }
  }

  async function addSelectionToPanel() {
    if (!panel) return;
    
    // Add small delay to ensure webview is fully ready
    await new Promise(resolve => setTimeout(resolve, 50));
    
    const editor = vscode.window.activeTextEditor;
    if (!editor) return;

    const selectionText = editor.document.getText(editor.selection);
    if (!selectionText.trim()) return;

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

export function deactivate() {
  // nothing to clean up
}

function getWebviewHtml(
  webview: vscode.Webview,
  context: vscode.ExtensionContext
): string {
  const mediaPath = vscode.Uri.joinPath(context.extensionUri, 'media');
  const htmlPath = vscode.Uri.joinPath(mediaPath, 'webview.html');

  const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaPath, 'webview.css'));
  const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(mediaPath, 'webview.js'));

  const html = fs.readFileSync(htmlPath.fsPath, 'utf8');

  return html.replace('{{styleUri}}', styleUri.toString()).replace('{{scriptUri}}', scriptUri.toString());
}
