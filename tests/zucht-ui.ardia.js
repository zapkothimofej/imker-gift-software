// Run with ardia browse script --close tests/zucht-ui.ardia.js against the local app on port 3277.
// The example starts in memory. Never create a series in the user's own inventory.
const result = await withTab(
  "http://127.0.0.1:3277/zucht/index.html?beispiel=1",
  async (p) =>
    p.evaluate(() => {
      const find = (selector) => {
        const node = document.querySelector(selector);
        if (!node) throw Error("Missing " + selector);
        return node;
      };
      const check = (condition, label) => {
        if (!condition) throw Error(label);
      };
      const click = (selector) => {
        const node = find(selector);
        check(
          node.checkVisibility() && !node.disabled,
          selector + " is unavailable",
        );
        node.click();
      };
      const input = (selector, value) => {
        const field = find(selector);
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      };
      const visible = (selector) => find(selector).checkVisibility();
      const series = () => click("nav [data-tab=notes]");
      const task = () => click(".centered .primary");
      const advance = () => click("aside .primary");
      const plan = () => click("#planning .primary");
      find('a[href="./index.html"]');
      click('[data-action="go(5,6)"]');
      find(".agenda button");
      series();
      click("header .icon");
      click("[data-value=start]");
      plan();
      click("[data-value=colony]");
      input("[name=mom]", "M12");
      plan();
      click(".back");
      check(find("[name=mom]").value === "M12", "Planning lost mother");
      plan();
      plan();
      task();
      check(!document.querySelector("aside"), "Unexpected confirmation");
      click(".feedback button");
      task();
      task();
      input("#yes", 25);
      check(find("aside .primary").disabled, "Overcount accepted");
      input("#yes", 18);
      advance();
      input("#no", 4);
      advance();
      check(find(".entry:last-child b").textContent === "2", "Partial count");
      advance();
      task();
      check(find("#yes").value === "18", "Accepted count lost");
      advance();
      check(find("#no").value === "4", "Rejected count lost");
      input("#no", 6);
      advance();
      check(!visible("aside .secondary"), "Unknown count after full review");
      advance();
      check(
        find(".pickdate [aria-pressed=true]").dataset.action === "seriesDay(2)",
        "Next task",
      );
      click(".segments button:nth-child(2)");
      click('[data-action^="manualDates"]');
      check(
        document.querySelectorAll("#manual label:not([hidden]) input")
          .length === 1,
        "Single date editor",
      );
      click("aside .icon");
      click(".segments button:last-child");
      click('[data-action="go(5,0,2)"]');
      check(!visible("#notes"), "Notes should start collapsed");
      click("#module details:nth-of-type(2) summary");
      check(visible("#notes"), "Notes not reachable");
      series();
      click('[data-action="go(5,2)"]');
      click("#module summary");
      input(".new-order input", "Mia");
      click(".new-order>.primary");
      click(".new-order .row .primary");
      check(find("#module").innerText.includes("Mia"), "Order not visible");
      click("nav [data-tab=hives]");
      input('input[type="search"]', "K01");
      click(".group details button");
      click('[data-action^="go(5,3,"]');
      check(
        document.querySelectorAll(".pd details[open]").length === 0,
        "Pedigree controls expanded",
      );
      click(".back");
      click('[data-action^="go(5,9,"]');
      check(
        find("#module").innerText.includes("Zuchtkarte"),
        "Queen card missing",
      );
      click(".taskMenu button:nth-child(2)");
      check(visible(".workPanel[open] input"), "Card fields missing");
      click(".back");
      check(visible(".taskMenu button"), "Card menu missing");
      series();
      click("section details summary");
      click('[data-action="go(5,10)"]');
      click("#compare");
      check(find("#prediction").innerText.includes("%"), "Missing prediction");
      series();
      click("section details summary");
      click('[data-action="go(5,7)"]');
      check(visible(".seasonIntro"), "Season not available");
      input(".workPanel[open] input", "2026-03-01");
      click(".workPanel[open] .primary");
      check(
        visible(".workPanel[open] input[placeholder]"),
        "Capacity step missing",
      );
      input(".workPanel[open] input[placeholder]", "Pflegevolk 12");
      click(".workPanel[open] .primary");
      click(".taskMenu button:last-child");
      click(".workPanel[open] button");
      click("#module .primary");
      check(
        find(".workPanel[open] select").options.length === 2,
        "Resource not saved",
      );
      click(".back");
      check(visible(".taskMenu button"), "Assignment menu missing");
      series();
      click('[data-action="go(5,2)"]');
      click('[data-action="go(5,8)"]');
      check(
        find("#module").innerText.includes("Warteliste"),
        "Missing waitlist",
      );
      click(".taskMenu button");
      input(".workPanel[open] input", "Mira");
      click(".workPanel[open] .primary");
      check(
        find("#module").innerText.includes("Mira"),
        "Waiting list not saved",
      );
      click(".back");
      click(".taskMenu button:last-child");
      check(visible(".workPanel[open] input"), "Seller fields missing");
      return "OK";
    }),
);

log(result);
