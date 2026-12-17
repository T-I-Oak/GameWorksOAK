const stylesheetUrls = [
    new URL('../styles/layers.css', import.meta.url),
    new URL('../styles/saveRecoveryNotice.css', import.meta.url)
];

export function showSaveRecoveryNotice(retry) {
    const host = document.createElement('gameworks-save-recovery');
    host.lang = 'ja';
    const root = host.attachShadow({ mode: 'open' });
    const stylesheets = stylesheetUrls.map(url => {
        const stylesheet = document.createElement('link');
        stylesheet.rel = 'stylesheet';
        stylesheet.href = url.href;
        return stylesheet;
    });

    const notice = document.createElement('section');
    notice.className = 'SaveRecoveryNotice texture-save-recovery';
    notice.setAttribute('aria-labelledby', 'save-recovery-title');
    notice.addEventListener('contextmenu', event => event.preventDefault());

    const message = document.createElement('div');
    message.setAttribute('role', 'alert');
    const heading = document.createElement('h2');
    heading.className = 'title';
    heading.id = 'save-recovery-title';
    heading.textContent = '保存に失敗しました';
    const description = document.createElement('p');
    description.textContent = '保存が完了する前にゲームを閉じると、未保存の変更は失われます。';
    message.append(heading, description);

    const button = document.createElement('button');
    button.className = 'SaveRecoveryButton texture-save-retry';
    button.type = 'button';
    button.tabIndex = -1;
    button.textContent = '再試行する';
    button.addEventListener('click', retry, { once: true });

    notice.append(message, button);
    root.append(...stylesheets, notice);
    (document.body ?? document.documentElement).append(host);
    return host;
}
