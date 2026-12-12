(() => {
  const byteUnits = { MB: 1e6, GB: 1e9, TB: 1e12, KiB: 2 ** 10, MiB: 2 ** 20, GiB: 2 ** 30, TiB: 2 ** 40 };
  const speedUnits = { Mbps: 1e6, Gbps: 1e9 };
  const number = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 1 });
  const tcpNumber = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 2 });
  const bdpNumber = new Intl.NumberFormat("zh-TW", { maximumFractionDigits: 3 });
  const unavailable = "—";

  const toBytes = (value, unit) => value * byteUnits[unit];
  const toBps = (value, unit) => value * speedUnits[unit];
  const calcTheoretical = (fileBytes, bandwidthBps) => fileBytes * 8 / bandwidthBps;
  const calcTcpLimit = (windowBytes, rttMs) => windowBytes * 8 / (rttMs / 1000);
  const calcBdp = (bandwidthBps, rttMs) => bandwidthBps * (rttMs / 1000) / 8;

  function calcActual(fileBytes, bandwidthBps, efficiencyPercent, tcpBps = Infinity) {
    const effectiveBandwidthBps = bandwidthBps * (efficiencyPercent / 100);
    const throughputBps = Math.min(effectiveBandwidthBps, tcpBps);
    const bottleneck = tcpBps < effectiveBandwidthBps ? "延遲／視窗" : "頻寬";
    return { seconds: calcTheoretical(fileBytes, throughputBps), throughputBps, bottleneck };
  }

  function formatBytes(bytes, formatter = bdpNumber) {
    const unit = bytes >= byteUnits.GB ? "GB" : bytes >= byteUnits.MB ? "MB" : "KB";
    return `${formatter.format(bytes / (unit === "KB" ? 1e3 : byteUnits[unit]))} ${unit}`;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return unavailable;
    if (seconds < 1) return `${number.format(Math.round(seconds * 1000))} 毫秒`;

    const ticksPerDay = 864000;
    const dayTicks = Math.round((seconds % 86400) * 10);
    const days = Math.floor(seconds / 86400) + Math.floor(dayTicks / ticksPerDay);
    const ticks = dayTicks % ticksPerDay;
    const parts = [
      [days, "天"],
      [Math.floor(ticks / 36000), "小時"],
      [Math.floor((ticks % 36000) / 600), "分"],
      [(ticks % 600) / 10, "秒"],
    ];
    return parts.filter(([value]) => value > 0).map(([value, unit]) => `${number.format(value)} ${unit}`).join(" ");
  }

  const isPositive = (value) => Number.isFinite(value) && value > 0;
  const isBlank = (input) => input.value === "" && !input.validity.badInput;
  const isValid = (input) => input.validity.valid && (
    isPositive(input.valueAsNumber) || (!input.required && isBlank(input))
  );

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  function init() {
    for (const calculator of document.querySelectorAll(".bw-calc:not([data-initialized])")) {
      const find = (id) => calculator.querySelector(`#bw-${id}`);
      const form = calculator.querySelector("form");
      const size = find("size");
      const sizeUnit = find("size-unit");
      const speed = find("speed");
      const speedUnit = find("speed-unit");
      const efficiency = find("efficiency");
      const efficiencyValue = find("efficiency-value");
      const rtt = find("rtt");
      const windowSize = find("window");
      const windowUnit = find("window-unit");
      const theoretical = find("theoretical");
      const actual = find("actual");
      const rate = find("rate");
      const tcpResult = find("tcp-result");
      const tcp = find("tcp");
      const bottleneckResult = find("bottleneck");
      const bdp = find("bdp");
      const presets = [
        [find("speed-presets"), speed, speedUnit, toBps],
        [find("rtt-presets"), rtt, null, (value) => value],
        [find("window-presets"), windowSize, windowUnit, toBytes],
      ].flatMap(([group, input, unitInput, convert]) => Array.from(group.querySelectorAll("button"), (button) => ({
        button, input, unitInput, convert,
      })));
      const fields = [size, speed, rtt, windowSize];
      const announcer = calculator.querySelector(".bw-calc__announcer");
      let announceTimer;
      let announcedField;

      function update() {
        const fileBytes = toBytes(size.valueAsNumber, sizeUnit.value);
        const bandwidthBps = toBps(speed.valueAsNumber, speedUnit.value);
        const windowBytes = toBytes(windowSize.valueAsNumber, windowUnit.value);
        const percent = efficiency.valueAsNumber;
        const hasRtt = !isBlank(rtt);

        setText(efficiencyValue, `${percent}%`);
        efficiency.setAttribute("aria-valuetext", `${percent}%`);
        for (const { button, input, unitInput, convert } of presets) {
          const current = convert(input.valueAsNumber, unitInput?.value);
          const preset = convert(Number(button.dataset.value), button.dataset.unit);
          button.setAttribute("aria-pressed", String(current === preset));
        }

        const tcpBps = hasRtt ? calcTcpLimit(windowBytes, rtt.valueAsNumber) : Infinity;
        const valid = fields.every(isValid) && [fileBytes, bandwidthBps, windowBytes].every(isPositive)
          && (!hasRtt || isPositive(tcpBps));

        tcpResult.hidden = !hasRtt;
        bdp.hidden = !hasRtt;
        if (!valid) {
          for (const output of [theoretical, actual, rate, tcp, bottleneckResult, bdp]) setText(output, unavailable);
          return;
        }

        const { seconds, throughputBps, bottleneck } = calcActual(fileBytes, bandwidthBps, percent, tcpBps);
        setText(theoretical, formatTime(calcTheoretical(fileBytes, bandwidthBps)));
        setText(actual, formatTime(seconds));
        setText(rate, `${number.format(throughputBps / 8e6)} MB/s（${number.format(throughputBps / 1e6)} Mbps）`);
        setText(tcp, hasRtt ? `${tcpNumber.format(tcpBps / 1e6)} Mbps` : unavailable);
        setText(bottleneckResult, `瓶頸：${bottleneck}`);
        setText(bdp, hasRtt
          ? `BDP 約 ${formatBytes(calcBdp(bandwidthBps, rtt.valueAsNumber))}，目前視窗 ${formatBytes(windowBytes, tcpNumber)}（把線路塞滿需要的在途資料量）`
          : unavailable);
      }

      for (const field of fields) {
        const error = calculator.querySelector(`#${field.dataset.error}`);
        const hint = field.getAttribute("aria-describedby");
        let edited = false;

        function showError(shown) {
          if (error.hidden === !shown) return;
          error.hidden = !shown;
          field.setAttribute("aria-invalid", String(shown));
          field.setAttribute("aria-describedby", shown ? `${hint} ${error.id}` : hint);

          if (shown || announcedField === field) {
            clearTimeout(announceTimer);
            announcer.textContent = "";
          }
          if (shown) {
            announcedField = field;
            announceTimer = setTimeout(() => { announcer.textContent = error.textContent; }, 500);
          }
        }

        field.addEventListener("input", () => {
          edited = true;
          if (isValid(field)) showError(false);
        });
        field.addEventListener("blur", () => {
          if (edited) showError(!isValid(field));
        });
      }

      for (const { button, input, unitInput } of presets) {
        button.addEventListener("click", () => {
          input.value = button.dataset.value;
          if (unitInput) unitInput.value = button.dataset.unit;
          input.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }

      form.addEventListener("input", update);
      form.addEventListener("submit", (event) => event.preventDefault());
      calculator.dataset.initialized = "true";
      update();
    }
  }

  if (typeof document !== "undefined") {
    if (typeof document$ !== "undefined") document$.subscribe(() => init());
    else if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
    else init();
  }

  if (typeof module !== "undefined") {
    module.exports = { toBytes, toBps, calcTheoretical, calcActual, calcTcpLimit, calcBdp, formatBytes, formatTime };
  }
})();
