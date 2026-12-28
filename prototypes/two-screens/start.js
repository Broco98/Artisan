const asked = new URLSearchParams(location.search)
root.dataset.postView = 'list'
root.dataset.theme = asked.get('theme') ?? 'light'
begin(asked.get('amount') ?? 'some')
read()
draw()
document.fonts.ready.then(() => shell.querySelectorAll('textarea').forEach(fit))
