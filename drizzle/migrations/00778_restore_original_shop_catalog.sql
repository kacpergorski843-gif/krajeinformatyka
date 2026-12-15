-- Restore the original COUNTRY RP shop catalogue supplied by the project owner.
-- Idempotent seed: safe to apply to an already populated shop_items table.
insert into public.shop_items
(code,name,category,description,building,cost_kr,cost_coal,cost_oil,cost_copper,cost_iron,cost_uranium,income_kr,upkeep_coal,produces,produces_amount,sort_order,active)
values
('factory_1','Fabryka I','buildings','Koszt: 150 mld KR. Dochód: +20 mld KR dziennie.','factory_1',150000000000,0,0,0,0,0,20000000000,0,null,0,10,true),
('factory_2','Fabryka II','buildings','Koszt: 300 mld KR. Dochód: +50 mld KR dziennie. Wymaga Fabryki I.','factory_2',300000000000,0,0,0,0,0,50000000000,0,null,0,20,true),
('factory_3','Fabryka III','buildings','Koszt: 600 mld KR. Dochód: +80 mld KR dziennie. Wymaga Fabryki II.','factory_3',600000000000,0,0,0,0,0,80000000000,0,null,0,30,true),
('factory_4','Fabryka IV','buildings','Koszt: 1,5 bln KR. Dochód: +150 mld KR dziennie. Zużycie: 50 węgla dziennie. Wymaga Fabryki III.','factory_4',1500000000000,0,0,0,0,0,150000000000,50,null,0,40,true),
('factory_5','Fabryka V','buildings','Koszt: 3,5 bln KR. Dochód: +250 mld KR dziennie. Zużycie: 100 węgla dziennie. Wymaga Fabryki IV.','factory_5',3500000000000,0,0,0,0,0,250000000000,100,null,0,50,true),
('mine_coal','Wytwórnia węgla','buildings','Koszt: 300 mld KR. Produkuje +100 węgla dziennie. Limit: 3 wytwórnie tego surowca na region.','mine_coal',300000000000,0,0,0,0,0,0,0,'coal',100,110,true),
('mine_oil','Wytwórnia ropy','buildings','Koszt: 300 mld KR. Produkuje +100 ropy dziennie. Limit: 3 wytwórnie tego surowca na region.','mine_oil',300000000000,0,0,0,0,0,0,0,'oil',100,120,true),
('mine_copper','Wytwórnia miedzi','buildings','Koszt: 300 mld KR. Produkuje +100 miedzi dziennie. Limit: 3 wytwórnie tego surowca na region.','mine_copper',300000000000,0,0,0,0,0,0,0,'copper',100,130,true),
('mine_iron','Wytwórnia żelaza','buildings','Koszt: 300 mld KR. Produkuje +100 żelaza dziennie. Limit: 3 wytwórnie tego surowca na region.','mine_iron',300000000000,0,0,0,0,0,0,0,'iron',100,140,true),
('mine_uranium','Wytwórnia uranu','buildings','Koszt: 3 bln KR. Produkuje +25 uranu dziennie. Limit: 3 wytwórnie tego surowca na region.','mine_uranium',3000000000000,0,0,0,0,0,0,0,'uranium',25,150,true),
('missile_1','Rakieta I','military','Koszt: 1,5 bln KR + 1 200 ropy. Niszczy 1 wybrany budynek.',null,1500000000000,0,1200,0,0,0,0,0,null,0,210,true),
('missile_2','Rakieta II','military','Koszt: 2,5 bln KR + 2 400 ropy. Niszczy 2 wybrane budynki.',null,2500000000000,0,2400,0,0,0,0,0,null,0,220,true),
('missile_3','Rakieta III','military','Koszt: 10 bln KR + 500 uranu. Niszczy wszystkie fabryki LUB wszystkie wytwórnie w wybranym regionie.',null,10000000000000,0,0,0,0,500,0,0,null,0,230,true),
('aa','Obrona przeciwlotnicza (OPL)','military','Koszt: 1 bln KR + 750 miedzi za 1 OPL. Nie zajmuje miejsca i nie ma limitu. 1 OPL przechwytuje Rakietę I, 2 OPL Rakietę II, 10 OPL Rakietę III.',null,1000000000000,0,0,750,0,0,0,0,null,0,240,true),
('soldiers','500 000 żołnierzy','military','Koszt: 1 bln KR + 1 000 ropy. Daje +1 głos w wojnie; maksymalnie +6 głosów z żołnierzy.',null,1000000000000,0,1000,0,0,0,0,0,null,0,310,true),
('tanks','50 czołgów','military','Koszt: 1 bln KR + 1 000 żelaza. Daje +1 głos w wojnie; maksymalnie +4 głosy z czołgów.',null,1000000000000,0,0,0,1000,0,0,0,null,0,320,true),
('fort_1','Fortyfikacja I','buildings','Koszt: 1 bln KR + 200 żelaza. Daje +1 głos w wojnie. Maksymalnie 1 fortyfikacja na region; zajmuje 1 miejsce.','fort_1',1000000000000,0,0,0,200,0,0,0,null,0,410,true),
('fort_2','Fortyfikacja II','buildings','Koszt: 2,5 bln KR + 400 żelaza. Daje +2 głosy w wojnie. Ulepszenie Fortyfikacji I.','fort_2',2500000000000,0,0,0,400,0,0,0,null,0,420,true),
('fort_3','Fortyfikacja III','buildings','Koszt: 5 bln KR + 700 żelaza. Daje +3 głosy w wojnie. Ulepszenie Fortyfikacji II.','fort_3',5000000000000,0,0,0,700,0,0,0,null,0,430,true)
on conflict (code) do update set
 name=excluded.name, category=excluded.category, description=excluded.description, building=excluded.building,
 cost_kr=excluded.cost_kr, cost_coal=excluded.cost_coal, cost_oil=excluded.cost_oil,
 cost_copper=excluded.cost_copper, cost_iron=excluded.cost_iron, cost_uranium=excluded.cost_uranium,
 income_kr=excluded.income_kr, upkeep_coal=excluded.upkeep_coal, produces=excluded.produces,
 produces_amount=excluded.produces_amount, sort_order=excluded.sort_order, active=excluded.active;

-- Factory VI was added after the original catalogue and is hidden from the restored shop.
update public.shop_items set active=false where code='factory_6';
