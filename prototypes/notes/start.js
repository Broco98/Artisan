root.dataset.theme = asked.get('theme') ?? 'light'
state.items = sampleItems(state.amount)
show(state.variant)
document.fonts.ready.then(() => fitAll())
