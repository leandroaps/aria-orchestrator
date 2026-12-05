// Inlined in <head>: the site's only client code. It wires the Copy buttons
// of the install blocks. Without JavaScript the buttons stay hidden (the
// `js` class shows them) and the commands remain selectable text. The
// clipboard can refuse (insecure context, denied permission); the label
// then stays as it was.
(() => {
	document.documentElement.classList.add("js");
	document.addEventListener("click", (event) => {
		const button = event.target.closest?.("button[data-copy]");
		if (!button || !navigator.clipboard) return;
		const label = button.textContent;
		navigator.clipboard.writeText(button.dataset.copy).then(
			() => {
				button.textContent = button.dataset.copied;
				setTimeout(() => {
					button.textContent = label;
				}, 1600);
			},
			() => {},
		);
	});
})();
