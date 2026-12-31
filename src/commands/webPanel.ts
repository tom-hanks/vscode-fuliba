import * as vscode from 'vscode';
import * as path from 'path';
import { renderPage } from '../render';
import Global from '../global';

/**
 * 内嵌网页面板。
 *
 * 正文里点到「不是站内帖子、也不是门户文章」的链接时走这里：在 VS Code 里新开一个
 * 编辑器标签，用 iframe 把网页装进去 —— 不再把系统浏览器唤起来。
 *
 * 每个地址一个标签（同地址复用），因为外链常常要几个并排对照着看。
 * 顶部留了「在浏览器打开」按钮：iframe 被站点的 X-Frame-Options 挡住时，
 * 这是用户自己点的兜底，不是自动跳转。
 */

/** 已打开的网页面板，key 是规范化后的地址 */
const panels = new Map<string, vscode.WebviewPanel>();

/** 只认 http/https，别的协议（mailto:、javascript: 等）不接 */
export function normalizeWebUrl(raw: string): string | undefined {
	try {
		const url = new URL(raw);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') {
			return undefined;
		}
		return url.toString();
	} catch {
		return undefined;
	}
}

function shortTitle(url: URL): string {
	const host = url.hostname.replace(/^www\./, '');
	return host.length <= 22 ? host : `${host.slice(0, 22)}…`;
}

/**
 * 打开（或激活已打开的）内嵌网页面板。
 * 返回 false 表示地址不合法、没开成，调用方可以自己决定怎么兜底。
 */
export function openWebPage(raw: string): boolean {
	const url = normalizeWebUrl(raw);
	if (!url) {
		return false;
	}

	const existing = panels.get(url);
	if (existing) {
		existing.reveal();
		return true;
	}

	const parsed = new URL(url);
	const panel = vscode.window.createWebviewPanel('fulibaWeb', shortTitle(parsed), vscode.ViewColumn.Active, {
		enableScripts: true,
		retainContextWhenHidden: true,
		enableFindWidget: true,
		// 页面只有内联样式和脚本，不需要读扩展目录；给 html 根只是为了跟其它面板一致
		localResourceRoots: [vscode.Uri.file(path.join(Global.context!.extensionPath, 'html'))],
	});
	panel.iconPath = vscode.Uri.file(path.join(Global.context!.extensionPath, 'resources', 'icon.png'));
	panel.webview.html = renderPage(panel.webview, 'web.html', { url, title: shortTitle(parsed) });
	panels.set(url, panel);

	panel.webview.onDidReceiveMessage((message: { command: string }) => {
		if (message.command === 'openInBrowser') {
			void vscode.env.openExternal(vscode.Uri.parse(url));
		}
	});

	panel.onDidDispose(() => {
		if (panels.get(url) === panel) {
			panels.delete(url);
		}
	});
	return true;
}

/** 关闭全部内嵌网页面板，扩展停用时调用 */
export function disposeWebPanels(): void {
	panels.forEach((panel) => panel.dispose());
	panels.clear();
}
