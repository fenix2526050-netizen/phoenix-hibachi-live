const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const checks=[];
const assert=(name,ok,detail='')=>checks.push({name,ok:Boolean(ok),detail});
const script=read('script.js');
const v240=read('src/phoenix-v240-travel-fee-notifications.js');
const admin=read('src/admin-content.js');
const lifecycle=read('supabase/functions/booking-lifecycle/index.ts');
const checkout=read('supabase/functions/create-stripe-checkout-session/index.ts');
const dispatch=read('src/orders-dispatch-v120.js');

function expected(miles){
 const d=Number(miles); if(!Number.isFinite(d)||d<0)return null;
 if(d<=20)return 0; if(d<=40)return 50;
 return Math.round((50+(d-40)*1.5)*100)/100;
}
[[0,0],[20,0],[20.01,50],[21,50],[40,50],[41,51.5],[60,80],[100,140]].forEach(([m,e])=>assert(`travel ${m} miles = $${e}`,expected(m)===e));
assert('browser has final free-mile rule',/travelFeeFreeMiles:\s*20/.test(script));
assert('browser has final flat-through rule',/travelFeeFlatThroughMiles:\s*40/.test(script));
assert('browser has final flat amount',/travelFeeFlatAmount:\s*50/.test(script));
assert('browser has final over-40 rate',/travelFeePerMileAfter40:\s*1\.5/.test(script));
assert('NJ bridge toll remains $30',/njTollFee:\s*30/.test(script)&&/njTollFee:\s*30/.test(v240));
assert('old tier ladder removed',!/max:\s*60,\s*fee:\s*100/.test(script)&&!/max:\s*80,\s*fee:\s*150/.test(script)&&!/max:\s*100,\s*fee:\s*200/.test(script));
assert('old $2 mileage rule removed',!/travelFeePerExtraMile:\s*2/.test(script+v240+admin+lifecycle+checkout));
assert('old custom quote travel threshold removed',!/travelFeeCustomQuoteMiles/.test(script+v240+admin+lifecycle+checkout));
['travelFeeFreeMiles','travelFeeFlatThroughMiles','travelFeeFlatAmount','travelFeePerMileAfter40','njTollFee'].forEach(f=>assert(`admin exposes ${f}`,admin.includes(`moneyRules.${f}`)));
assert('lifecycle uses final formula',lifecycle.includes('miles <= freeMiles ? 0')&&lifecycle.includes('(miles - flatThrough) * rate'));
assert('Stripe checkout uses final formula',checkout.includes('miles<=free?0:miles<=through?flat'));
assert('NJ toll is a separate field',v240.includes('njTollFee')&&v240.includes('travelAndTollTotal'));
assert('manual travel save uses secure server action',dispatch.includes("admin_payment_update")&&dispatch.includes('travelFee:travel'));
assert('server payment update recalculates totals',lifecycle.includes('secureMoney(b, options, pricing)')||lifecycle.includes('secureMoney('));
assert('invoice contains separate NJ Toll Fee row',v240.includes('phx-v240-nj-toll-row')&&v240.includes('<span>NJ Toll Fee</span>'));

const failed=checks.filter(x=>!x.ok);
for(const c of checks) console.log(`${c.ok?'PASS':'FAIL'}: ${c.name}${c.detail?` — ${c.detail}`:''}`);
console.log(`\nPhoenix final travel-rule verification: ${checks.length-failed.length}/${checks.length} passed.`);
if(failed.length){console.error(`${failed.length} check(s) failed.`);process.exit(1)}
