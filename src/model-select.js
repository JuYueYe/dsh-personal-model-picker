//#region lib/types/client/ModelSelect.js
/**
* ModelSelect: the composer's named model seat (`conversation.input.model`).
* Two-level selection per figma 496:26454's MenuDropdown: the root menu is
* the Model / Effort row pair (label + current value + a right chevron),
* each drilling into its own list — the provider-grouped model list over
* the shared directory, and the effort levels. The trigger (313:14108's
* ToggleButton) shows both: model name + effort in the caption tone.
* Data and submission ride the SAME per-session ModelDirectory as the
* /model popup; exact-model reasoning metadata and the selected effort come
* from the Host rather than a client-owned vocabulary. A rejected selection
* announces through the shared transient Toast anchored to the composer
* card; the in-menu strip with Retry remains the catalog-load surface.
*/
/** Effort level ids → dictionary keys. Adapters report opaque ids ("low", "xhigh"); the Host
 * may instead hand back an already-localized display name, which passes through untouched. */
const EFFORT_LABEL_KEYS = {
	off: "effort.level.off",
	minimal: "effort.level.minimal",
	low: "effort.level.low",
	medium: "effort.level.medium",
	high: "effort.level.high",
	xhigh: "effort.level.xhigh",
	max: "effort.level.max"
};
/** Icon exports were renamed across DSH core versions (IconXxx14/16 → IconXxxRegular). Resolve
 * them defensively: a missing export must render as "no icon" instead of throwing, because a
 * throw inside the seat's render makes the slot ledger abdicate the whole model entry. */
const iconOrNull = (Icon) => Icon ?? (() => null);
const IconDataOutlineRegular = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.IconDataOutlineRegular);
const IconChevronDownOutlineRegular = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.IconChevronDownOutlineRegular);
const IconChevronRightOutlineRegular = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.IconChevronRightOutlineRegular);
const IconCheckOutlineRegular = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.IconCheckOutlineRegular);
const IconWarningOutlineRegular = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.IconWarningOutlineRegular);
const Toast = iconOrNull(_deepseek_ai_dsh_client_ui_primitives.Toast);
/** Unplaced portal card: hidden but laid out at a fixed origin so offsetWidth/offsetHeight are real (Menu primitive's measure pass). */
const MEASURE_STYLE = {
	visibility: "hidden",
	left: 0,
	top: 0
};

/**
* Fixed card height for the provider/model pane. place() anchors the card by its
* BOTTOM edge (top = trigger.top - 8 - measured height), so any height change
* while hovering also moves the card's top edge - and with it the provider rows
* under a stationary pointer, which flips the hover to another provider and
* starts a resize loop. A constant height (28px column header + 320px model
* column + the card's own padding) removes the loop: hovering a provider only
* swaps the right column's contents, which scroll.
*/
const MODEL_PANE_HEIGHT = 348;
/**
* Render the composer model seat.
* @param props - owner share (locked) + injected face (shared directory
* store/verbs) + the standard locale seat.
* @returns the trigger and, while open, the two-level menu.
*/
function ModelSelect({ locked, available, directory, load, select, t, renderSlot, useDocumentPortal }) {
	const Portal = useDocumentPortal();
	const [detail, setDetail] = (0, react.useState)(null);
	const effortDisplayName = (value) => {
		const key = EFFORT_LABEL_KEYS[String(value).toLowerCase()];
		return key === void 0 ? value : t(key);
	};
	const state = (0, react.useSyncExternalStore)((fn) => directory.subscribe(fn), () => directory.getSnapshot());
	const [open, setOpen] = (0, react.useState)(false);
	const [pane, setPane] = (0, react.useState)("root");
	const lastActionRef = (0, react.useRef)("load");
	const [toast, setToast] = (0, react.useState)(null);
	const toastSeq = (0, react.useRef)(0);
	const rootRef = (0, react.useRef)(null);
	const triggerRef = (0, react.useRef)(null);
	const menuRef = (0, react.useRef)(null);
	const [menuPos, setMenuPos] = (0, react.useState)(null);
	const [providerSearchOpen, setProviderSearchOpen] = (0, react.useState)(false);
	const [providerSearch, setProviderSearch] = (0, react.useState)("");
	const providerSearchRef = (0, react.useRef)(null);
	const effortTriggerRef = (0, react.useRef)(null);
	const itemRefs = (0, react.useRef)([]);
	const id = (0, react.useId)();
	const choices = (0, react.useMemo)(() => state.groups.flatMap((group) => group.models.map((model) => ({
		group,
		model,
		selection: {
			provider: group.id,
			model: model.id,
			...model.reasoning?.defaultEffort === void 0 ? {} : { reasoningEffort: model.reasoning.defaultEffort }
		}
	}))), [state.groups]);
	const currentChoice = choices[state.current === null ? -1 : choices.findIndex((c) => c.selection.provider === state.current?.provider && c.selection.model === state.current.model)];
	const reasoning = currentChoice?.model.reasoning;
	const effectiveEffort = state.current?.reasoningEffort ?? reasoning?.defaultEffort;
	const effortLabel = reasoning === void 0 ? void 0 : effectiveEffort === void 0 ? t("effort.providerDefault") : effortDisplayName(reasoning.efforts.find((level) => level.id === effectiveEffort)?.name ?? effectiveEffort);
	const effortChoices = (0, react.useMemo)(() => reasoning === void 0 ? [] : [...reasoning.defaultEffort === void 0 ? [{
		key: "provider-default",
		effort: void 0,
		label: t("effort.providerDefault")
	}] : [], ...reasoning.efforts.map((effort) => ({
		key: `effort:${effort.id}`,
		effort: effort.id,
		label: effortDisplayName(effort.name)
	}))], [reasoning, t]);
	const busy = state.status === "selecting";
	const reload = () => {
		lastActionRef.current = "load";
		load();
	};
	(0, react.useEffect)(() => {
		if (!open) return;
		const closeOutside = (event) => {
			if (rootRef.current?.contains(event.target) === true) return;
			if (menuRef.current?.contains(event.target) === true) return;
			setOpen(false);
		};
		document.addEventListener("mousedown", closeOutside);
		return () => {
			document.removeEventListener("mousedown", closeOutside);
		};
	}, [open]);
	(0, react.useLayoutEffect)(() => {
		if (!open) {
			setMenuPos(null);
			return;
		}
		const place = () => {
			/* v8 ignore next 2 -- the trigger ref is attached whenever the menu is open. */
			const rect = (pane === "effort" ? effortTriggerRef.current : triggerRef.current)?.getBoundingClientRect();
			if (rect === void 0) return;
			const MARGIN = 12;
			const GAP = 8;
			const modelPane = pane.startsWith("model");
			const anchor = rootRef.current?.getBoundingClientRect();
			// The provider column has to show names in full, so the card may grow past the trigger
			// area: at least 380px (a ~150px provider column once the 40% split applies), capped by
			// the viewport. Names longer than the column wrap instead of ellipsizing.
			const width = Math.min(Math.max(anchor?.width ?? 320, 420), window.innerWidth - MARGIN * 2, 560);
			// Measure after applying the constrained width; both columns share this card.
			if (menuRef.current && modelPane) {
				menuRef.current.style.width = `${width}px`;
				menuRef.current.style.minWidth = "0";
				menuRef.current.style.height = `${MODEL_PANE_HEIGHT}px`;
				menuRef.current.style.maxHeight = "none";
			}
			const lw = menuRef.current?.offsetWidth ?? width;
			const lh = menuRef.current?.offsetHeight ?? 196;
			const placement = menuPlacement(rect, { width: window.innerWidth, height: window.innerHeight }, { width: lw, height: lh }, { side: MARGIN, gap: GAP });
			setMenuPos({
				left: placement.left, top: placement.top, boxSizing: "border-box", overflow: "hidden",
				width: modelPane ? placement.width : undefined, minWidth: modelPane ? 0 : undefined,
				// Override the stylesheet's `max-width: min(420px, 100vw - 32px)` so the computed
				// width above is the real ceiling; otherwise the provider column silently shrinks.
				maxWidth: modelPane ? placement.width : undefined,
				height: modelPane ? placement.height : undefined,
				maxHeight: placement.height, borderRadius: 12
			});
		};
		place();
		window.addEventListener("scroll", place, true);
		window.addEventListener("resize", place);
		return () => {
			window.removeEventListener("scroll", place, true);
			window.removeEventListener("resize", place);
		};
	}, [
		open,
		pane,
		state
	]);
	const show = () => {
		setPane("root");
		setOpen(true);
		reload();
	};
	const close = (restoreFocus = false) => {
		setOpen(false);
		setPane("root");
		if (restoreFocus) queueMicrotask(() => {
			triggerRef.current?.focus();
		});
	};
	const controls = {
		locked: locked || busy,
		dismiss: () => close(true),
		reportFailure: (text) => setToast({ seq: ++toastSeq.current, text })
	};
	const moveFocus = (offset) => {
		// Disabled rows cannot take focus: skipping them keeps ArrowUp/Down responsive while
		// a selection is in flight (every model row is disabled during `busy`).
		const items = Array.from(menuRef.current?.querySelectorAll("button[role]:not(:disabled)") ?? []);
		if (items.length === 0) return;
		const active = items.findIndex((item) => item === document.activeElement);
		items[(Math.max(active, 0) + offset + items.length) % items.length]?.focus();
	};
	const onRootKeyDown = (event) => {
		if (event.key === "Escape" && open) {
			event.preventDefault();
			close(true);
			return;
		}
		if (!open) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			moveFocus(event.key === "ArrowDown" ? 1 : -1);
		}
	};
	// Wait through the initial vertical leg, then renew the grace period
	// while the pointer advances toward the model column.
	const hover = (0, react.useRef)(null);
	const cancelHover = () => {
		if (hover.current) window.clearTimeout(hover.current.timer);
		hover.current = null;
	};
	const activateProvider = (next) => {
		cancelHover();
		setPane(next);
	};
	const trackProvider = (next, x, y) => {
		const previous = hover.current;
		if (previous?.next === next) {
			const dx = x - previous.x;
			const dy = Math.abs(y - previous.y);
			if (dx < 2 && dy < 5) return;
		}
		cancelHover();
		const pending = { next, x, y };
		hover.current = pending;
		pending.timer = window.setTimeout(() => {
			if (hover.current === pending) activateProvider(next);
		}, 300);
	};
	(0, react.useEffect)(() => cancelHover, [open, pane, providerSearch, available]);
	const onBlur = (event) => {
		if (event.relatedTarget instanceof Node && (rootRef.current?.contains(event.relatedTarget) === true || menuRef.current?.contains(event.relatedTarget) === true)) return;
		close();
	};
	const settleSelection = (accepted) => {
		if (accepted) {
			if (rootRef.current !== null) close(true);
			return;
		}
		const message = directory.getSnapshot().error;
		if (message !== null) {
			toastSeq.current += 1;
			setToast({
				seq: toastSeq.current,
				text: t("error.action", { message })
			});
		}
	};
	const choose = (selection) => {
		if (state.current?.provider === selection.provider && state.current.model === selection.model) {
			close(true);
			return;
		}
		lastActionRef.current = "select";
		select(selection).then(settleSelection);
	};
	const chooseEffort = (effort) => {
		if (state.current === null) return;
		if (effectiveEffort === effort) {
			close(true);
			return;
		}
		const selection = {
			provider: state.current.provider,
			model: state.current.model,
			...effort === void 0 ? {} : { reasoningEffort: effort }
		};
		lastActionRef.current = "select";
		select(selection).then(settleSelection);
	};
	const waiting = state.current === null && state.status === "loading";
	const modelLabel = waiting ? t("trigger.loading") : currentChoice?.model.name ?? (state.current === null ? t("trigger.fallback") : `${state.current.provider}/${state.current.model}`);
	const triggerLabel = effortLabel === void 0 ? modelLabel : `${modelLabel} · ${effortLabel}`;
	const triggerAria = waiting ? t("trigger.loading") : state.current === null ? t("trigger.selectAria") : effortLabel === void 0 ? t("trigger.aria", { model: modelLabel }) : t("trigger.ariaEffort", {
		model: modelLabel,
		effort: effortLabel
	});
	itemRefs.current = [];
	let itemIndex = 0;
	const filteredGroups = providerSearch.trim() === "" ? state.groups : state.groups.filter((group) => group.name.toLocaleLowerCase().includes(providerSearch.trim().toLocaleLowerCase()));
	const preferredProviderId = pane.startsWith("model:") ? pane.slice("model:".length) : state.current?.provider ?? state.groups[0]?.id;
	const activeGroup = filteredGroups.find((group) => group.id === preferredProviderId) ?? filteredGroups[0];
	const activeProviderId = activeGroup?.id;
	(0, react.useEffect)(() => {
		if (providerSearchOpen) providerSearchRef.current?.focus();
	}, [providerSearchOpen]);
	if (!available) return null;
	const labelFor = (group, model, placement, selected) => renderSlot("conversation.input.model.label", {
		provider: group.provider, model, placement, selected
	}, { fallback: model.name ?? model.id });
	const modelEffortLabel = (model) => {
		const r = model.reasoning;
		if (r === void 0) return t("effort.placeholder");
		if (state.current?.provider === activeGroup?.id && state.current.model === model.id && effortLabel !== void 0) return effortLabel;
		const eff = r.defaultEffort;
		if (eff === void 0) return t("effort.providerDefault");
		return r.efforts.find((level) => level.id === eff)?.name ?? eff;
	};
	const itemRef = () => {
		const at = itemIndex++;
		return (node) => {
			itemRefs.current[at] = node;
		};
	};
	return (0, react_jsx_runtime.jsxs)("div", {
		ref: rootRef,
		className: ModelSelect_module_css_default.root,
		style: { display: "flex", alignItems: "center", gap: 4 },
		onKeyDown: onRootKeyDown,
		onBlur,
		children: [
			(0, react_jsx_runtime.jsxs)("button", {
				ref: triggerRef,
				type: "button",
				className: ModelSelect_module_css_default.trigger,
				"aria-label": triggerAria,
				"aria-haspopup": "menu",
				"aria-expanded": open,
				"aria-controls": open ? `${id}-menu` : void 0,
				title: triggerLabel,
				disabled: locked,
				onClick: () => {
					if (open && pane !== "effort") close();
					else show();
				},
				children: [
					(0, react_jsx_runtime.jsx)(IconDataOutlineRegular, {
						className: ModelSelect_module_css_default.triggerIcon,
						size: 16
					}),
					(0, react_jsx_runtime.jsx)("span", {
						className: ModelSelect_module_css_default.triggerLabel,
						children: currentChoice ? labelFor(currentChoice.group, currentChoice.model, "trigger", true) : modelLabel
					}),
					(0, react_jsx_runtime.jsx)(IconChevronDownOutlineRegular, { className: clsx(ModelSelect_module_css_default.chevron, open && ModelSelect_module_css_default.chevronOpen) })
				]
			}),
			(0, react_jsx_runtime.jsxs)("button", {
				ref: effortTriggerRef, type: "button", className: ModelSelect_module_css_default.trigger,
				"aria-label": t("menu.effort"), "aria-haspopup": "menu", "aria-expanded": open && pane === "effort",
				disabled: locked || busy,
				title: effortChoices.length === 0 ? t("empty.efforts") : t("menu.effort"),
				onClick: () => { if (open && pane === "effort") close(); else { setPane("effort"); setOpen(true); reload(); } },
				children: [t("effort.prefix"), effortLabel ?? t("effort.providerDefault"), (0, react_jsx_runtime.jsx)(IconChevronDownOutlineRegular, {})]
			}),
			open && (0, react_jsx_runtime.jsx)(Portal, { children: (0, react_jsx_runtime.jsxs)("div", {
				ref: menuRef,
				id: `${id}-menu`,
				className: ModelSelect_module_css_default.menu,
				style: menuPos ?? MEASURE_STYLE,
				role: "menu",
				"aria-label": pane === "detail" ? detail.title : t("menu.aria"),
				"aria-busy": state.status === "loading" || busy,
				children: [
					pane === "root" && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsxs)("button", {
						ref: itemRef(),
						type: "button",
						role: "menuitem",
						className: ModelSelect_module_css_default.cell,
						onClick: () => {
							setPane("model");
						},
						children: [
							(0, react_jsx_runtime.jsx)("span", {
								className: ModelSelect_module_css_default.cellLabel,
								children: t("menu.model")
							}),
							(0, react_jsx_runtime.jsx)("span", {
								className: ModelSelect_module_css_default.cellValue,
								children: currentChoice ? labelFor(currentChoice.group, currentChoice.model, "menu", true) : modelLabel
							}),
							(0, react_jsx_runtime.jsx)(IconChevronRightOutlineRegular, { className: ModelSelect_module_css_default.cellChevron })
						]
					}), (0, react_jsx_runtime.jsxs)("button", {
						ref: itemRef(),
						type: "button",
						role: "menuitem",
						className: ModelSelect_module_css_default.cell,
						onClick: () => {
							setPane("effort");
						},
						children: [
							(0, react_jsx_runtime.jsx)("span", {
								className: ModelSelect_module_css_default.cellLabel,
								children: t("menu.effort")
							}),
							(0, react_jsx_runtime.jsx)("span", {
								className: ModelSelect_module_css_default.cellValue,
								children: effortLabel
							}),
							(0, react_jsx_runtime.jsx)(IconChevronRightOutlineRegular, { className: ModelSelect_module_css_default.cellChevron })
						]
					})] }),
					pane === "root" && renderSlot("conversation.input.model.options", {
						...controls,
						openPane: (next) => { setDetail(next); setPane("detail"); }
					}),
					pane === "detail" && renderSlot("conversation.input.model.pane", controls, { entryKey: detail.key }),
					pane.startsWith("model") && (0, react_jsx_runtime.jsxs)("div", {
						className: "personal-model-columns",
						style: { display: "grid", gridTemplateColumns: "minmax(0, 40%) minmax(0, 1fr)", gridTemplateRows: "28px minmax(0, 1fr)", width: "100%", height: "100%", minHeight: 0, overflow: "hidden" },
						children: [
							(0, react_jsx_runtime.jsxs)("div", { style: { gridColumn: 1, gridRow: 1, padding: "2px 4px", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 4 }, children: [providerSearchOpen ? (0, react_jsx_runtime.jsx)("input", { ref: providerSearchRef, type: "search", value: providerSearch, "aria-label": t("provider.search"), placeholder: t("provider.search"), onChange: (event) => setProviderSearch(event.target.value), onKeyDown: (event) => { if (event.key === "Escape") { setProviderSearch(""); setProviderSearchOpen(false); } }, style: { minWidth: 0, width: "100%", height: 24, boxSizing: "border-box", border: "1px solid var(--dsw-alias-border-l1)", borderRadius: 6, padding: "0 6px", color: "var(--dsw-alias-label-primary)", background: "var(--dsw-alias-bg-layer-1)", font: "inherit" } }) : (0, react_jsx_runtime.jsx)("span", { children: t("menu.provider") }), (0, react_jsx_runtime.jsx)("button", { type: "button", "aria-label": providerSearchOpen ? t("action.closeSearch") : t("provider.search"), title: providerSearchOpen ? t("action.closeSearch") : t("provider.search"), onClick: () => { if (providerSearchOpen) { setProviderSearch(""); setProviderSearchOpen(false); } else setProviderSearchOpen(true); }, style: { flex: "none", width: 24, height: 24, display: "grid", placeItems: "center", padding: 0, border: 0, borderRadius: 6, color: "var(--dsw-alias-label-secondary)", background: "transparent", cursor: "pointer" }, children: providerSearchOpen ? (0, react_jsx_runtime.jsx)("span", { "aria-hidden": true, children: "×" }) : (0, react_jsx_runtime.jsx)("svg", { "aria-hidden": true, viewBox: "0 0 16 16", width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 1.6, children: [(0, react_jsx_runtime.jsx)("circle", { cx: 6.8, cy: 6.8, r: 4.6 }), (0, react_jsx_runtime.jsx)("path", { d: "m10.2 10.2 3.2 3.2" })] }) })] }),
							(0, react_jsx_runtime.jsxs)("div", {
								style: { gridColumn: 1, gridRow: 2, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "0 3px 2px 0" },
								children: [
									filteredGroups.map((group) => {
										const providerSelected = state.current?.provider === group.id;
										const providerActive = group.id === activeProviderId;
										return (0, react_jsx_runtime.jsxs)("button", {
											ref: itemRef(), title: group.name, type: "button", role: "menuitemradio", "aria-checked": providerSelected,
											className: clsx(ModelSelect_module_css_default.option, providerActive && ModelSelect_module_css_default.selected),
											style: { width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 8 },
											onMouseEnter: (event) => trackProvider(`model:${group.id}`, event.clientX, event.clientY),
											onMouseMove: (event) => trackProvider(`model:${group.id}`, event.clientX, event.clientY),
											onMouseLeave: cancelHover,
											onFocus: () => activateProvider(`model:${group.id}`),
											onClick: () => activateProvider(`model:${group.id}`),
											children: [(0, react_jsx_runtime.jsx)("span", { className: ModelSelect_module_css_default.optionCopy, style: { minWidth: 0 }, children: (0, react_jsx_runtime.jsx)("span", { className: ModelSelect_module_css_default.modelName, style: { whiteSpace: "normal", overflowWrap: "anywhere", textOverflow: "clip", lineHeight: "18px" }, children: group.name }) }), providerSelected && (0, react_jsx_runtime.jsx)("span", { className: ModelSelect_module_css_default.check, children: (0, react_jsx_runtime.jsx)(IconCheckOutlineRegular, {}) })]
										}, group.id);
									}),
									filteredGroups.length === 0 && (0, react_jsx_runtime.jsx)("div", { className: ModelSelect_module_css_default.empty, style: { padding: "6px" }, children: t("provider.searchEmpty") }),
									state.failures.map((failure) => (0, react_jsx_runtime.jsx)("div", { className: ModelSelect_module_css_default.warning, children: t("warning.groupLoad", { name: failure.name, message: failure.message }) }, failure.id))
								]
							}),
							activeGroup !== void 0 && (0, react_jsx_runtime.jsxs)("div", {
								key: activeGroup.id,
								onMouseEnter: cancelHover,
								style: { gridColumn: 2, gridRow: "1 / 3", minWidth: 0, minHeight: 0, overflowY: "auto", overflowX: "hidden", padding: "0 0 2px 4px", borderLeft: "1px solid var(--dsw-alias-border-l1)" },
								children: [(0, react_jsx_runtime.jsx)("div", { style: { position: "sticky", top: 0, background: "var(--dsw-alias-bg-layer-1)", padding: "4px 6px", height: 28, boxSizing: "border-box", color: "var(--dsw-alias-label-secondary)", fontSize: 12, fontWeight: 600 }, children: t("menu.model") }), activeGroup.models.map((model) => {
									const selected = state.current?.provider === activeGroup.id && state.current.model === model.id;
									return (0, react_jsx_runtime.jsxs)("button", {
										ref: itemRef(), type: "button", role: "menuitemradio", "aria-checked": selected, className: clsx(ModelSelect_module_css_default.option, selected && ModelSelect_module_css_default.selected), title: model.name ?? model.id, disabled: busy,
										onClick: () => {
											const reasoningEffort = reasoningEffortForModel(state.current, activeGroup.id, model);
											choose({ provider: activeGroup.id, model: model.id, ...reasoningEffort === void 0 ? {} : { reasoningEffort } });
										},
										children: [(0, react_jsx_runtime.jsx)("span", { className: ModelSelect_module_css_default.optionCopy, style: { display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, children: labelFor(activeGroup, model, "option", selected) }), (0, react_jsx_runtime.jsx)("span", { className: ModelSelect_module_css_default.check, children: selected ? (0, react_jsx_runtime.jsx)(IconCheckOutlineRegular, {}) : null })]
									}, model.id);
								})]
							})
						]
					}),
					pane === "effort" && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [state.error !== null && lastActionRef.current === "load" && (0, react_jsx_runtime.jsxs)("div", {
						className: ModelSelect_module_css_default.error,
						children: [(0, react_jsx_runtime.jsx)("span", { children: t("error.action", { message: state.error }) }), (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: ModelSelect_module_css_default.retry,
							onClick: reload,
							children: t("action.reload")
						})]
					}), effortChoices.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
						className: ModelSelect_module_css_default.empty,
						children: t("empty.efforts")
					}) : effortChoices.map((level) => (0, react_jsx_runtime.jsxs)("button", {
						ref: itemRef(),
						type: "button",
						role: "menuitemradio",
						"aria-checked": effectiveEffort === level.effort,
						className: clsx(ModelSelect_module_css_default.option, effectiveEffort === level.effort && ModelSelect_module_css_default.selected),
						disabled: busy,
						onClick: () => {
							chooseEffort(level.effort);
						},
						children: [(0, react_jsx_runtime.jsx)("span", {
							className: ModelSelect_module_css_default.optionCopy,
							children: (0, react_jsx_runtime.jsx)("span", {
								className: ModelSelect_module_css_default.modelName,
								children: level.label
							})
						}), (0, react_jsx_runtime.jsx)("span", {
							className: ModelSelect_module_css_default.check,
							children: effectiveEffort === level.effort ? (0, react_jsx_runtime.jsx)(IconCheckOutlineRegular, {}) : null
						})]
					}, level.key))] })
				]
			}) }),
			toast !== null && (0, react_jsx_runtime.jsx)(Toast, {
				text: toast.text,
				icon: (0, react_jsx_runtime.jsx)(IconWarningOutlineRegular, {}),
				anchor: rootRef.current?.closest("[data-composer-card]") ?? null,
				onDone: () => {
					setToast(null);
				}
			}, toast.seq)
		]
	});
}
//#endregion
