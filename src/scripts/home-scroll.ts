import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const main = document.getElementById("main-content");
const panels = ["process", "work", "the-lab"]
	.map((id) => document.getElementById(id))
	.filter((panel): panel is HTMLElement => panel instanceof HTMLElement);

const stops = ["hero", "process", "work", "the-lab", "contact"]
	.map((id) => document.getElementById(id))
	.filter((stop): stop is HTMLElement => stop instanceof HTMLElement);

// Pinned panels live inside a pin-spacer; its position is the panel's real place in the document.
const anchorOf = (element: HTMLElement) =>
	element.parentElement?.classList.contains("pin-spacer") ? element.parentElement : element;
const documentTop = (element: HTMLElement) => anchorOf(element).getBoundingClientRect().top + window.scrollY;

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const scrollToSection = (target: HTMLElement, behavior: ScrollBehavior) => {
	window.scrollTo({ top: documentTop(target), behavior });
};

// Section anchors (navbar, rail, CTAs) must account for pinned panels.
document.addEventListener("click", (event) => {
	const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href^="#"]');
	if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey) return;
	const target = document.getElementById(link.hash.slice(1));
	if (!target || !stops.includes(target)) return;
	event.preventDefault();
	scrollToSection(target, reduceMotion() ? "auto" : "smooth");
	history.replaceState(null, "", link.hash);
});

const navLinks = [...document.querySelectorAll<HTMLAnchorElement>("[data-nav-link], [data-rail-link]")];
const railPct = document.querySelector<HTMLElement>("[data-rail-pct]");
const railFill = document.querySelector<HTMLElement>("[data-rail-fill]");
let activeId = "";
// Section offsets only change when ScrollTrigger refreshes; measuring them on every scroll forced layout each frame.
let stopTops: number[] = [];
const measureStops = () => {
	stopTops = stops.map(documentTop);
};

const updateProgress = (progress: number) => {
	if (railPct) railPct.textContent = String(Math.round(progress * 100)).padStart(3, "0");
	railFill?.style.setProperty("--rail-progress", progress.toFixed(3));

	if (stopTops.length !== stops.length) measureStops();
	const probe = window.scrollY + window.innerHeight * 0.45;
	const current = stops.reduce((found, stop, index) => (stopTops[index] <= probe ? stop : found), stops[0]);
	if (!current || current.id === activeId) return;
	activeId = current.id;
	navLinks.forEach((link) => {
		const id = link.dataset.navLink ?? link.dataset.railLink;
		if (id === activeId) link.setAttribute("aria-current", "true");
		else link.removeAttribute("aria-current");
	});
};

if (main && panels.length === 3) {
	const media = gsap.matchMedia();
	let disposed = false;

	const setup = async () => {
		await document.fonts.ready;
		if (disposed) return;

		media.add("(prefers-reduced-motion: no-preference)", () => {
			// Reserve scroll distance so Process stays pinned until all five steps light up.
			main.dataset.processHold = "on";

			panels.slice(0, -1).forEach((panel, index) => {
				const next = panels[index + 1];
				ScrollTrigger.create({
					id: `home-overlap-${panel.id}`,
					trigger: panel,
					// Read tall panels completely before the following section covers them.
					start: () => (panel.offsetHeight > window.innerHeight ? "bottom bottom" : "top top"),
					endTrigger: next,
					end: "top top",
					pin: true,
					pinSpacing: false,
					anticipatePin: 1,
					invalidateOnRefresh: true,
				});

				// The covered panel recedes, like a card pushed back into the stack.
				const veil = panel.querySelector<HTMLElement>(":scope > .panel-veil") ?? panel.appendChild(Object.assign(document.createElement("span"), { className: "panel-veil" }));
				veil.setAttribute("aria-hidden", "true");
				gsap.timeline({
					scrollTrigger: { trigger: next, start: "top bottom", end: "top top", scrub: true, invalidateOnRefresh: true },
				})
					.to(panel, { scale: 0.93, ease: "none" }, 0)
					.fromTo(veil, { opacity: 0 }, { opacity: 0.75, ease: "none" }, 0);
			});

			// Section headings assemble on entry: rule extends, index rises, title wipes in.
			main.querySelectorAll<HTMLElement>("[data-hud-head]").forEach((head) => {
				const rule = head.querySelector(".hud-head__rule");
				const index = head.querySelector(".hud-head__index");
				const title = head.querySelector(".hud-head__title");
				const extras = head.querySelectorAll(".hud-head__kicker, .hud-head__tag");
				gsap.timeline({ scrollTrigger: { trigger: head, start: "top 85%", once: true } })
					.from(rule, { scaleX: 0, duration: 0.9, ease: "power3.inOut" }, 0)
					.from(index, { yPercent: 70, autoAlpha: 0, duration: 0.8, ease: "power3.out" }, 0.1)
					.from(title, { clipPath: "inset(0 100% 0 0)", duration: 0.7, ease: "power3.inOut", clearProps: "clipPath" }, 0.2)
					.from(extras, { autoAlpha: 0, x: -10, duration: 0.4, stagger: 0.1, ease: "steps(4)" }, 0.45);
			});

			// Direction modules slot in one after another, like cartridges loading.
			gsap.from(main.querySelectorAll(".work__intro > *, [data-deck] > *"), {
				y: 60,
				autoAlpha: 0,
				duration: 0.8,
				ease: "power3.out",
				stagger: 0.1,
				clearProps: "transform,opacity,visibility",
				scrollTrigger: { trigger: ".work__intro", start: "top 85%", once: true },
			});

			gsap.from("[data-outro-line]", {
				yPercent: 60,
				autoAlpha: 0,
				duration: 0.9,
				ease: "power3.out",
				stagger: 0.15,
				scrollTrigger: { trigger: "#contact", start: "top 70%", once: true },
			});

			// Stacked modules (tablet & mobile) change the section height when another one opens:
			// re-measure the pins, or The Lab slides over the last modules before they can be read.
			const deck = main.querySelector<HTMLElement>("[data-deck]");
			let deckHeight = deck?.offsetHeight ?? 0;
			let deckTimer = 0;
			const deckObserver = new ResizeObserver(() => {
				window.clearTimeout(deckTimer);
				deckTimer = window.setTimeout(() => {
					if (!deck || deck.offsetHeight === deckHeight) return;
					deckHeight = deck.offsetHeight;
					ScrollTrigger.refresh();
					// Refresh re-inserts the pinned section, which replays its CSS intros: skip them to the end.
					deck.getAnimations({ subtree: true }).forEach((animation) => {
						if (Number.isFinite(animation.effect?.getComputedTiming().endTime)) animation.finish();
					});
				}, 600); // After the module's own intro (~1.1s from the click) has played.
			});
			if (deck) deckObserver.observe(deck);

			return () => {
				window.clearTimeout(deckTimer);
				deckObserver.disconnect();
				delete main.dataset.processHold;
			};
		}, main);

		const progressTrigger = ScrollTrigger.create({
			start: 0,
			end: "max",
			onUpdate: (self) => updateProgress(self.progress),
		});
		// Fires after every trigger (pins included) has been recalculated.
		ScrollTrigger.addEventListener("refresh", () => {
			measureStops();
			updateProgress(progressTrigger.progress);
		});

		ScrollTrigger.refresh();
		const destination = stops.find((stop) => `#${stop.id}` === window.location.hash);
		if (destination) {
			// Pin setup can reset the browser's initial fragment scroll.
			scrollToSection(destination, "instant");
			ScrollTrigger.update();
		}
		main.dataset.homeScroll = "ready";
	};

	void setup();
	window.addEventListener("pagehide", () => {
		disposed = true;
		media.revert();
	}, { once: true });
}
