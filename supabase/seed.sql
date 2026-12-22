-- Demo data for the local database, loaded by `pnpm db:reset`.
-- Every company, maker, model, price and specification is fictional and marked
-- is_demo. It mirrors the demo-data.ts files in src/features. No user accounts.

insert into public.categories (slug, name, short_name, description, image_path, image_alt, sort_order) values
  ('smt-electronics-assembly', 'SMT & electronics assembly', 'SMT & electronics', 'Machines that print, place, solder and inspect components on circuit boards.', '/images/categories/smt-electronics-assembly.webp', 'Placement nozzles lowering parts onto a circuit board', 1),
  ('cnc-metalworking', 'CNC & metalworking', 'CNC & metalworking', 'Machines that cut, turn, mill and form metal, from single lathes to full cells.', '/images/categories/cnc-metalworking.webp', 'A cutting tool turning a steel shaft on a lathe', 2),
  ('construction-earthmoving', 'Construction & earthmoving', 'Construction', 'Machines for digging, loading, lifting and concrete work on site.', '/images/categories/construction-earthmoving.webp', 'A crawler excavator on a gravel site', 3),
  ('packaging-processing', 'Packaging & processing', 'Packaging', 'Machines that fill, label and process food, drink and pharmaceutical products.', '/images/categories/packaging-processing.webp', 'Glass bottles passing under filling nozzles', 4),
  ('plastics-rubber', 'Plastics & rubber', 'Plastics & rubber', 'Machines that mold, extrude and form plastic and rubber.', '/images/categories/plastics-rubber.webp', 'Plastic granules in the hopper of a molding machine', 5),
  ('textile-printing', 'Textile & printing', 'Textile & printing', 'Machines for weaving, finishing and printing.', '/images/categories/textile-printing.webp', 'Warp threads running through a weaving loom', 6),
  ('material-handling-logistics', 'Material handling & logistics', 'Material handling', 'Machines that lift, move and store goods in a warehouse.', '/images/categories/material-handling-logistics.webp', 'A forklift carrying a pallet through a warehouse aisle', 7),
  ('power-energy', 'Power & energy', 'Power & energy', 'Generators, compressors and other plant-room equipment.', '/images/categories/power-energy.webp', 'A diesel generator set in a plant room', 8),
  ('agriculture-forestry', 'Agriculture & forestry', 'Agriculture', 'Machines for field work, harvesting and timber.', '/images/categories/agriculture-forestry.webp', 'A tractor pulling a disc harrow across a field', 9),
  ('other-industrial-machinery', 'Other industrial machinery', 'Other machinery', 'Surface treatment, cooling and other machines that fit no category above.', '/images/categories/other-industrial-machinery.webp', 'Meshing steel gears on a large machine', 10);

insert into public.categories (parent_id, slug, name, sort_order)
select parent.id, child.slug, child.name, child.sort_order
from (values
  ('smt-electronics-assembly', 'smt-electronics-assembly-pick-and-place', 'Pick-and-place', 1),
  ('smt-electronics-assembly', 'smt-electronics-assembly-printers', 'Printers', 2),
  ('smt-electronics-assembly', 'smt-electronics-assembly-reflow-ovens', 'Reflow ovens', 3),
  ('smt-electronics-assembly', 'smt-electronics-assembly-aoi', 'AOI', 4),
  ('smt-electronics-assembly', 'smt-electronics-assembly-conveyors', 'Conveyors', 5),
  ('cnc-metalworking', 'cnc-metalworking-mills', 'Mills', 1),
  ('cnc-metalworking', 'cnc-metalworking-lathes', 'Lathes', 2),
  ('cnc-metalworking', 'cnc-metalworking-routers', 'Routers', 3),
  ('cnc-metalworking', 'cnc-metalworking-laser-plasma', 'Laser & plasma', 4),
  ('cnc-metalworking', 'cnc-metalworking-presses', 'Presses', 5),
  ('construction-earthmoving', 'construction-earthmoving-excavators', 'Excavators', 1),
  ('construction-earthmoving', 'construction-earthmoving-loaders', 'Loaders', 2),
  ('construction-earthmoving', 'construction-earthmoving-cranes', 'Cranes', 3),
  ('construction-earthmoving', 'construction-earthmoving-concrete-equipment', 'Concrete equipment', 4),
  ('packaging-processing', 'packaging-processing-filling', 'Filling', 1),
  ('packaging-processing', 'packaging-processing-labeling', 'Labeling', 2),
  ('packaging-processing', 'packaging-processing-food-pharma-processing', 'Food & pharma processing', 3),
  ('plastics-rubber', 'plastics-rubber-injection-molding', 'Injection molding', 1),
  ('plastics-rubber', 'plastics-rubber-extrusion', 'Extrusion', 2),
  ('plastics-rubber', 'plastics-rubber-blow-molding', 'Blow molding', 3),
  ('textile-printing', 'textile-printing-weaving', 'Weaving', 1),
  ('textile-printing', 'textile-printing-finishing', 'Finishing', 2),
  ('textile-printing', 'textile-printing-printing', 'Printing', 3),
  ('material-handling-logistics', 'material-handling-logistics-forklifts', 'Forklifts', 1),
  ('material-handling-logistics', 'material-handling-logistics-conveyors', 'Conveyors', 2),
  ('material-handling-logistics', 'material-handling-logistics-warehouse-equipment', 'Warehouse equipment', 3),
  ('power-energy', 'power-energy-generators', 'Generators', 1),
  ('power-energy', 'power-energy-compressors', 'Compressors', 2),
  ('power-energy', 'power-energy-industrial-power', 'Industrial power', 3),
  ('agriculture-forestry', 'agriculture-forestry-tractors', 'Tractors', 1),
  ('agriculture-forestry', 'agriculture-forestry-field-equipment', 'Field equipment', 2),
  ('agriculture-forestry', 'agriculture-forestry-forestry', 'Forestry', 3),
  ('other-industrial-machinery', 'other-industrial-machinery-surface-treatment', 'Surface treatment', 1),
  ('other-industrial-machinery', 'other-industrial-machinery-cooling', 'Cooling', 2),
  ('other-industrial-machinery', 'other-industrial-machinery-general-plant', 'General plant', 3)
) as child (parent_slug, slug, name, sort_order)
join public.categories parent on parent.slug = child.parent_slug;

insert into public.organizations (slug, name, summary, city, province, status, is_demo) values
  ('ninebrook-equipment', 'Ninebrook Equipment', 'Demo supplier of SMT, packaging and textile machinery. The company, location and listings are fictional.', 'Shenzhen', 'Guangdong', 'approved', true),
  ('greyheron-industrial', 'Greyheron Industrial', 'Demo supplier of CNC, plastics and other industrial machinery. The company, location and listings are fictional.', 'Suzhou', 'Jiangsu', 'approved', true),
  ('millfennel-engineering', 'Millfennel Engineering', 'Demo supplier of construction, handling, power and agricultural machinery. The company, location and listings are fictional.', 'Xuzhou', 'Jiangsu', 'approved', true);

insert into public.listings (
  organization_id, category_id, slug, title, condition, description, manufacturer, model, year,
  city, province, country_code, price_visibility, currency, indicative_price, specifications,
  search_terms, status, is_demo, published_at
)
select o.id, c.id, d.slug, d.title, d.condition::public.listing_condition, d.description,
  d.manufacturer, d.model, d.year, d.city, d.province, 'CN',
  d.price_visibility::public.price_visibility, d.currency, d.price::numeric, d.specifications::jsonb,
  d.search_terms, 'approved', true, now()
from (values
  ('ninebrook-equipment', 'smt-electronics-assembly', 'pick-and-place-machine', 'Single-gantry pick-and-place machine', 'new', 'Places small components on short production runs and prototypes.', 'Kestermark', 'KM-P40', 2026, 'Shenzhen', 'Guangdong', 'quote_only', null, null, '[{"label":"Placement rate","value":"12,000 parts/h"},{"label":"Feeder slots","value":"40"},{"label":"Board size","value":"400 × 350 mm"}]', 'pick and place chip mounter smt surface mount'),
  ('ninebrook-equipment', 'smt-electronics-assembly', 'reflow-oven', 'Eight-zone reflow oven', 'used', 'Hot-air oven for lead-free soldering, with a hinged hood for cleaning.', 'Kestermark', 'KM-R8', 2021, 'Dongguan', 'Guangdong', 'indicative', 'USD', 18500, '[{"label":"Heating zones","value":"8"},{"label":"Conveyor width","value":"400 mm"},{"label":"Power supply","value":"380 V, 3-phase"}]', 'smt solder soldering surface mount'),
  ('greyheron-industrial', 'cnc-metalworking', 'vertical-milling-machine', 'CNC vertical milling machine', 'new', 'Three-axis mill with an automatic tool changer for general machining.', 'Orsteadt', 'OV-850', 2026, 'Suzhou', 'Jiangsu', 'quote_only', null, null, '[{"label":"Travel X/Y/Z","value":"850 × 500 × 550 mm"},{"label":"Spindle speed","value":"10,000 rpm"},{"label":"Tool positions","value":"24"}]', 'mill machining center centre vmc'),
  ('greyheron-industrial', 'cnc-metalworking', 'cnc-lathe', 'CNC flat-bed lathe', 'refurbished', 'Two-axis lathe with a chip conveyor, for shafts and flanges.', 'Orsteadt', 'OT-360', 2018, 'Wuxi', 'Jiangsu', 'indicative', 'USD', 26000, '[{"label":"Swing over bed","value":"360 mm"},{"label":"Turning length","value":"750 mm"},{"label":"Spindle bore","value":"52 mm"}]', 'turning lathe metal'),
  ('millfennel-engineering', 'construction-earthmoving', 'crawler-excavator', '22-tonne crawler excavator', 'used', 'Hydraulic excavator with a general-purpose bucket.', 'Brontvale', 'BX-220', 2020, 'Xuzhou', 'Jiangsu', 'indicative', 'USD', 58000, '[{"label":"Operating weight","value":"22,000 kg"},{"label":"Bucket capacity","value":"1.0 m³"},{"label":"Engine power","value":"118 kW"}]', 'digger earthmoving hydraulic 22 ton'),
  ('millfennel-engineering', 'construction-earthmoving', 'wheel-loader', 'Five-tonne wheel loader', 'new', 'Articulated loader for quarries, yards and ready-mix plants.', 'Brontvale', 'BL-50', 2026, 'Jining', 'Shandong', 'quote_only', null, null, '[{"label":"Rated load","value":"5,000 kg"},{"label":"Bucket capacity","value":"3.0 m³"},{"label":"Engine power","value":"162 kW"}]', 'front loader earthmoving 5 ton'),
  ('ninebrook-equipment', 'packaging-processing', 'rotary-filling-machine', 'Rotary bottle filling machine', 'new', 'Fills still liquids in glass or plastic bottles, with enclosed guarding.', 'Pallindro', 'PF-24', 2026, 'Zhangjiagang', 'Jiangsu', 'quote_only', null, null, '[{"label":"Filling heads","value":"24"},{"label":"Output","value":"8,000 bottles/h"},{"label":"Bottle volume","value":"250–1,500 ml"}]', 'filler bottling liquid beverage'),
  ('ninebrook-equipment', 'packaging-processing', 'bottle-labeling-machine', 'Wrap-around bottle labeling machine', 'used', 'Applies self-adhesive labels to round bottles on a conveyor.', 'Pallindro', 'PL-120', 2022, 'Guangzhou', 'Guangdong', 'indicative', 'USD', 9800, '[{"label":"Output","value":"120 bottles/min"},{"label":"Label height","value":"20–150 mm"},{"label":"Bottle diameter","value":"40–110 mm"}]', 'labeler labelling labeller'),
  ('greyheron-industrial', 'plastics-rubber', 'injection-molding-machine', '260-tonne injection molding machine', 'refurbished', 'Horizontal machine for housings, caps and household parts.', 'Orsteadt', 'OJ-260', 2019, 'Ningbo', 'Zhejiang', 'indicative', 'USD', 34000, '[{"label":"Clamping force","value":"2,600 kN"},{"label":"Shot weight","value":"620 g"},{"label":"Tie-bar spacing","value":"570 × 570 mm"}]', 'moulding plastic molder'),
  ('greyheron-industrial', 'plastics-rubber', 'pipe-extrusion-line', 'Single-screw pipe extrusion line', 'new', 'Extruder with a closed cooling tank for polyethylene pipe.', 'Orsteadt', 'OE-65', 2026, 'Qingdao', 'Shandong', 'quote_only', null, null, '[{"label":"Screw diameter","value":"65 mm"},{"label":"Pipe diameter","value":"20–110 mm"},{"label":"Output","value":"250 kg/h"}]', 'extruder plastic pe hdpe'),
  ('ninebrook-equipment', 'textile-printing', 'rapier-loom', 'Rapier weaving loom', 'used', 'Wide loom for cotton and blended fabrics.', 'Pallindro', 'PW-190', 2017, 'Shaoxing', 'Zhejiang', 'indicative', 'USD', 14500, '[{"label":"Reed width","value":"190 cm"},{"label":"Weft colors","value":"8"},{"label":"Speed","value":"520 picks/min"}]', 'weaving textile fabric cloth'),
  ('ninebrook-equipment', 'textile-printing', 'flexographic-press', 'Four-color flexographic press', 'refurbished', 'Inline press for paper labels and narrow-web packaging.', 'Pallindro', 'PX-4', 2019, 'Wenzhou', 'Zhejiang', 'quote_only', null, null, '[{"label":"Print stations","value":"4"},{"label":"Web width","value":"330 mm"},{"label":"Speed","value":"80 m/min"}]', 'flexo printing printer label'),
  ('millfennel-engineering', 'material-handling-logistics', 'forklift', 'Three-tonne diesel forklift', 'new', 'Counterbalance truck with an open cab and overhead guard.', 'Brontvale', 'BF-30', 2026, 'Hefei', 'Anhui', 'quote_only', null, null, '[{"label":"Rated load","value":"3,000 kg"},{"label":"Lift height","value":"3,000 mm"},{"label":"Fork length","value":"1,070 mm"}]', 'fork lift truck counterbalance warehouse'),
  ('millfennel-engineering', 'material-handling-logistics', 'roller-conveyor', 'Powered roller conveyor with curve', 'new', 'Modular line with a 90-degree curve for cartons and totes.', 'Kestermark', 'KC-600', 2026, 'Foshan', 'Guangdong', 'indicative', 'USD', 4200, '[{"label":"Roller width","value":"600 mm"},{"label":"Load","value":"50 kg/m"},{"label":"Line length","value":"6 m"}]', 'conveyor warehouse handling'),
  ('millfennel-engineering', 'power-energy', 'diesel-generator', '500 kVA diesel generator set', 'new', 'Open-frame set for standby or prime power.', 'Brontvale', 'BG-500', 2026, 'Fuzhou', 'Fujian', 'quote_only', null, null, '[{"label":"Prime power","value":"500 kVA"},{"label":"Voltage","value":"400 / 230 V"},{"label":"Frequency","value":"50 Hz"}]', 'genset power'),
  ('millfennel-engineering', 'power-energy', 'screw-compressor', '75 kW rotary screw air compressor', 'used', 'Oil-injected compressor supplied with a receiver tank.', 'Kestermark', 'KA-75', 2021, 'Shanghai', 'Shanghai', 'indicative', 'USD', 11200, '[{"label":"Motor power","value":"75 kW"},{"label":"Air delivery","value":"13 m³/min"},{"label":"Pressure","value":"8 bar"}]', 'air compressed'),
  ('millfennel-engineering', 'agriculture-forestry', 'tractor', '90 hp four-wheel-drive tractor', 'new', 'Cab tractor for tillage, haulage and loader work.', 'Brontvale', 'BT-904', 2026, 'Weifang', 'Shandong', 'quote_only', null, null, '[{"label":"Engine power","value":"66 kW (90 hp)"},{"label":"Drive","value":"4WD"},{"label":"Rear lift","value":"2,400 kg"}]', 'farm farming 4wd'),
  ('millfennel-engineering', 'agriculture-forestry', 'wood-chipper', 'Towable drum wood chipper', 'used', 'Trailer-mounted chipper for branches and small logs.', 'Brontvale', 'BC-250', 2020, 'Linyi', 'Shandong', 'indicative', 'USD', 12900, '[{"label":"Feed opening","value":"250 × 300 mm"},{"label":"Engine power","value":"55 kW"},{"label":"Weight","value":"2,300 kg"}]', 'forestry timber shredder'),
  ('greyheron-industrial', 'other-industrial-machinery', 'shot-blasting-machine', 'Hanger-type shot blasting machine', 'refurbished', 'Cleans castings and forgings hung on a rotating hook.', 'Orsteadt', 'OB-376', 2018, 'Yancheng', 'Jiangsu', 'quote_only', null, null, '[{"label":"Hook load","value":"600 kg"},{"label":"Chamber","value":"1,200 × 1,500 mm"},{"label":"Blast wheels","value":"2"}]', 'surface treatment sandblasting cleaning'),
  ('greyheron-industrial', 'other-industrial-machinery', 'water-chiller', 'Air-cooled industrial water chiller', 'new', 'Supplies cooling water to molding machines, lasers and process lines.', 'Kestermark', 'KW-30', 2026, 'Shenzhen', 'Guangdong', 'indicative', 'USD', 8700, '[{"label":"Cooling capacity","value":"88 kW"},{"label":"Outlet water","value":"7–20 °C"},{"label":"Refrigerant","value":"R410A"}]', 'cooling cooler')
) as d (supplier, category, slug, title, condition, description, manufacturer, model, year, city, province,
  price_visibility, currency, price, specifications, search_terms)
join public.organizations o on o.slug = d.supplier
join public.categories c on c.slug = d.category;

insert into public.listing_images (listing_id, path, alt_text)
select l.id, d.path, d.alt_text
from (values
  ('pick-and-place-machine', '/images/listings/pick-and-place-machine.webp', 'Drawing of a single-gantry pick-and-place machine'),
  ('reflow-oven', '/images/listings/reflow-oven.webp', 'Drawing of an eight-zone reflow oven'),
  ('vertical-milling-machine', '/images/listings/vertical-milling-machine.webp', 'Drawing of a CNC vertical milling machine'),
  ('cnc-lathe', '/images/listings/cnc-lathe.webp', 'Drawing of a CNC flat-bed lathe'),
  ('crawler-excavator', '/images/listings/crawler-excavator.webp', 'Drawing of a 22-tonne crawler excavator'),
  ('wheel-loader', '/images/listings/wheel-loader.webp', 'Drawing of a five-tonne wheel loader'),
  ('rotary-filling-machine', '/images/listings/rotary-filling-machine.webp', 'Drawing of a rotary bottle filling machine'),
  ('bottle-labeling-machine', '/images/listings/bottle-labeling-machine.webp', 'Drawing of a wrap-around bottle labeling machine'),
  ('injection-molding-machine', '/images/listings/injection-molding-machine.webp', 'Drawing of a 260-tonne injection molding machine'),
  ('pipe-extrusion-line', '/images/listings/pipe-extrusion-line.webp', 'Drawing of a single-screw pipe extrusion line'),
  ('rapier-loom', '/images/listings/rapier-loom.webp', 'Drawing of a rapier weaving loom'),
  ('flexographic-press', '/images/listings/flexographic-press.webp', 'Drawing of a four-color flexographic press'),
  ('forklift', '/images/listings/forklift.webp', 'Drawing of a three-tonne diesel forklift'),
  ('roller-conveyor', '/images/listings/roller-conveyor.webp', 'Drawing of a powered roller conveyor with curve'),
  ('diesel-generator', '/images/listings/diesel-generator.webp', 'Drawing of a 500 kVA diesel generator set'),
  ('screw-compressor', '/images/listings/screw-compressor.webp', 'Drawing of a 75 kW rotary screw air compressor'),
  ('tractor', '/images/listings/tractor.webp', 'Drawing of a 90 hp four-wheel-drive tractor'),
  ('wood-chipper', '/images/listings/wood-chipper.webp', 'Drawing of a towable drum wood chipper'),
  ('shot-blasting-machine', '/images/listings/shot-blasting-machine.webp', 'Drawing of a hanger-type shot blasting machine'),
  ('water-chiller', '/images/listings/water-chiller.webp', 'Drawing of an air-cooled industrial water chiller')
) as d (slug, path, alt_text)
join public.listings l on l.slug = d.slug;
