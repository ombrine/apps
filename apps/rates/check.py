"""Run from the Rates source directory with python3 check.py /path/to/ombrine."""
from pathlib import Path
import tempfile, subprocess, sys
source = Path("files/index.html").read_text()
stub = """
const pending = [];
const fetch = (url, opts) => new Promise(resolve => {
  pending.push({url, reply:data => resolve({ok:!!data, json:async()=>data})});
});
"""
test = """
const tick = () => new Promise(resolve => setTimeout(resolve,30));
let count = 0;
function check(condition,label) {
  if (!condition) throw Error(label);
  count++;
}
async function runTests() {
  const result = () => $('result').textContent;
  const statusText = () => $('status').textContent;
  const answer = (base, rate) => ({base, rates:{USD:rate}, date:'2026-03-10'});
  pending.shift().reply(null);
  await tick();
  check(statusText().includes('unavailable'), 'initial failure');
  $('refresh').click();
  pending.shift().reply({EUR:'Euro',GBP:'Pound',USD:'Dollar'});
  await tick();
  const old = pending.shift();
  from.value='GBP'; from.onchange();
  const current = pending.shift();
  check(current.url.endsWith('base=GBP&symbols=USD'), 'pair');
  amount.value='2,5'; amount.oninput();
  current.reply(answer('GBP',2));
  await tick();
  old.reply(answer('EUR',1.2));
  await tick();
  check(result()==='5' && statusText().includes('GBP'), 'old rate overwritten');
  check(pending.length === 1, 'stale history requested');
  const firstHistory = pending.shift();
  ranges[1].click();
  const secondHistory = pending.shift();
  check(secondHistory.url.includes('2026-03-03..2026-03-10'), 'history range');
  secondHistory.reply({base:'GBP',rates:{'2026-03-03':{USD:1},'2026-03-10':{USD:2}}});
  await tick();
  firstHistory.reply(null);
  await tick();
  check(!chart.hidden && $('summary').textContent.includes('100.00%'), 'stale history error');
  ranges[0].click();
  pending.shift().reply({base:'GBP',rates:{'2026-03-05':{USD:1},'2026-03-06':{USD:2},'2026-03-09':{USD:3}}});
  await tick();
  check(points.length===2 && points[0].date==='2026-03-06','last two fixings');
  ranges[3].click();
  check(periodStart('2024-02-29')==='2023-02-28','leap year');
  pending.shift().reply(null);
  ranges[2].click();
  check(periodStart('2024-03-31')==='2024-02-29','month end');
  pending.shift().reply(null);
  await tick();
  check(chart.hidden && result()==='5' && $('summary').textContent.includes('unavailable'), 'history failure');
  for(const bad of ['', ' ', '1.2.3', '0x10', 'NaN']) {
    amount.value=bad; amount.oninput();
    check(result()==='—' && !result.title && statusText().includes('number'), 'invalid amount '+bad);
  }
  amount.value='0'; amount.oninput();
  check(result()==='0' && !pending.length, 'zero/local edits');
  amount.value='5'; amount.oninput();
  to.value='GBP'; to.onchange();
  check(result()==='5' && !pending.length && chart.hidden,'same currency');
  to.value='USD'; to.onchange();
  check(result()==='—' && !$('note').textContent,'clear stale result');
  pending.shift().reply(answer('EUR',2));
  await tick();
  check(result()==='—' && statusText().includes('unavailable'), 'wrong base');
  $('swap').click();
  check(pending.shift().url.endsWith('base=USD&symbols=GBP'),'swap');
  const csv = 'date,open,high,low,close,volume\\n2026-03-09,9,10,8,10,1\\n2026-03-10,10,12,10,11,2';
  check(stockTrend(parseStock(csv)).price===11 && stockTrend(parseStock(csv)).change.toFixed(2)==='10.00','close change');
  let rejected=false;
  try { parseStock(csv.replace(',11,',',NaN,')); } catch (_) { rejected=true; }
  check(rejected,'invalid stock data');
  const bars = [{date:'2025-03-10',close:5}, ...parseStock(csv)];
  check(stockTrend(bars).values.length===2,'monthly closes');
  views[1].click();
  check(pending.length===1 && pending[0].url.includes('/AAPL/'),'stock on demand');
  const late=pending.shift();
  views[2].click();
  const coinRequest=pending.shift();
  check(coinRequest.url.includes('api.coingecko.com'),'crypto on demand');
  coinRequest.reply([{id:'bitcoin',current_price:123,last_updated:'2026-03-10T10:00:00Z',price_change_percentage_24h:2}]);
  await tick();
  late.reply(null);
  await tick();
  check($('rows').textContent.includes('BTC') && $('rows').textContent.includes('123') && !$('rows').textContent.includes('AAPL'),'late stock response');
  check(pending[0].url.includes('/bitcoin/market_chart'),'long coin history');
  pending.shift().reply({prices:[[Date.parse('2025-04-01'),10],[Date.parse('2026-03-09'),100]]});
  await tick();
  check($('rows').textContent.includes('23.00%'),'monthly crypto');
  check($('rows').textContent.includes('Unavailable') && $('boardStatus').textContent.includes('unavailable'),'partial quote failure');
  ranges[3].click();
  check(!pending.length && $('rows').textContent.includes('1130.00%'),'cached year');
  ranges[0].click();
  check($('rows').textContent.includes('2.00%'),'daily crypto');
  views[0].click();
  check(!$('currency').hidden && $('board').hidden,'return to converter');
  document.body.textContent='PASS '+count;
}
runTests().catch(e=>{document.body.textContent='FAIL '+e.message});
"""
with tempfile.TemporaryDirectory() as d:
    page = Path(d)/'check.html'
    page.write_text(source.replace("'use strict';", "'use strict';"+stub).replace('</script>',test+'</script>'))
    result = subprocess.check_output([sys.argv[1],'-dump','-wait','1200ms',page.as_uri()],text=True)
    print(result)
    if 'PASS 32' not in result: sys.exit(1)
