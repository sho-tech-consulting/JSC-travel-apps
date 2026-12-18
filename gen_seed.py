import json,uuid,datetime
R=json.load(open('shared/routes.json'))
U=lambda s: str(uuid.uuid5(uuid.NAMESPACE_URL,'tabi/'+s))
NOW='2026-12-01T09:00:00Z'
VEH=[('l1','1号車','large',53,100),('l2','2号車','large',53,200),('l3','3号車','large',53,300),('m1','1号車','medium',27,400),('m2','2号車','medium',27,500),('u1','1号車','micro',25,600),('u2','2号車','micro',25,700)]
vid={k:U('veh-'+k) for k,*_ in VEH}
ST={'確定':'confirmed','仮押さえ':'tentative','見積中':'quoting'}
base=datetime.date(2026,12,7)
CASES=[('l1',0,3,'確定','上海晴空旅行社 沖縄周遊','上海晴空旅行社','那覇・本部・恩納',38,'中国語（簡体字）'),('l1',5,2,'仮押さえ','台北 遠景旅行社 団体','台北 遠景旅行社','美ら海・古宇利',42,'中国語（繁体字）'),('l1',9,4,'確定','北京 華彩旅行社 研修団','北京 華彩旅行社','那覇・名護',40,'中国語（簡体字）'),
('l2',1,2,'見積中','香港 港湾旅行社 ツアー','香港 港湾旅行社','南部・糸満',35,'中国語（繁体字）'),('l2',4,1,'確定','クルーズ寄港客 送迎','クルーズ代理店','那覇港〜国際通り',45,'中国語（簡体字）'),('l2',7,5,'確定','広州 南方旅行社 周遊','広州 南方旅行社','本島一周',30,'中国語（簡体字）'),
('l3',2,6,'確定','杭州 西湖旅行社 周遊','杭州 西湖旅行社','本島一周',40,'中国語（簡体字）'),('l3',10,2,'仮押さえ','高雄 港都旅行社 団体','高雄 港都旅行社','恩納・読谷',28,'中国語（繁体字）'),
('m1',0,1,'確定','空港送迎（台湾団体）','台北 遠景旅行社','那覇空港',20,'中国語（繁体字）'),('m1',3,2,'見積中','深圳 企業視察団','深圳 企業','うるま・沖縄市',18,'中国語（簡体字）'),('m1',8,3,'確定','ゴルフツアー（香港）','香港 ゴルフクラブ','恩納',16,'中国語（繁体字）'),
('m2',5,4,'仮押さえ','成都 家族旅行団','成都 家族旅行','美ら海・本部',25,'中国語（簡体字）'),('m2',11,1,'確定','結婚式 送迎（上海）','上海 婚礼会社','恩納村',22,'中国語（簡体字）'),
('u1',1,1,'確定','空港送迎','個人手配','那覇空港',12,None),('u1',4,2,'確定','VIP 視察','VIP 顧客','那覇市内',10,'中国語（簡体字）'),('u1',9,1,'見積中','ダイビング送迎','ダイビングショップ','真栄田岬',8,None),
('u2',6,3,'仮押さえ','写真ツアー（台湾）','台湾 写真愛好会','古宇利島',9,'中国語（繁体字）'),('u2',12,2,'確定','DFS 買い物送迎','免税店','おもろまち',14,'中国語（簡体字）'),
('l2',-27,3,'確定','上海晴空旅行社 本島周遊（11月）','上海晴空旅行社','那覇・恩納',36,'中国語（簡体字）'),('l1',-20,2,'確定','台北 遠景旅行社 秋の団体','台北 遠景旅行社','美ら海・名護',40,'中国語（繁体字）'),
('l3',-15,4,'確定','北京 華彩旅行社 視察団（11月）','北京 華彩旅行社','那覇・うるま',38,'中国語（簡体字）'),('m1',-12,2,'確定','香港 港湾旅行社 小団体','香港 港湾旅行社','南部・糸満',20,'中国語（繁体字）'),
('l2',33,3,'見積中','上海晴空旅行社 春節ツアー','上海晴空旅行社','那覇・本部',45,'中国語（簡体字）')]
HOTELS=[('ホテル那覇シティ','那覇市'),('リゾートホテル海風','恩納村'),('美ら海ビューホテル','本部町'),('名護ベイリゾート','名護市'),('北谷サンセットホテル','北谷町'),('那覇ポートホテル','那覇市')]
DRIVERS=['比嘉 健','金城 誠','大城 翔','宮城 亮','新垣 守','玉那覇 勇','上原 隆','島袋 大']
GUIDES=['王 麗（中国語）','陳 美玲（中国語）','林 志明（中国語）','李 華（中国語）']
BUSY={'比嘉 健':[(base,base+datetime.timedelta(days=2))],'金城 誠':[(base,base+datetime.timedelta(days=2))]}
def pick_driver(start,sd,ed,exclude=()):
    for k in range(len(DRIVERS)):
        d=DRIVERS[(start+k)%len(DRIVERS)]
        if d in exclude: continue
        if all(ed<a or sd>b for a,b in BUSY.get(d,[])):
            BUSY.setdefault(d,[]).append((sd,ed)); return d
    return None
def gen_meta(i,st,sd,n,pax,area):
    m={}
    past=sd<base
    ed=sd+datetime.timedelta(days=n-1)
    nights=n-1
    tw=(pax+1)//2
    rooms=f'ツイン {tw}室' if pax%2==0 else f'ツイン {tw-1}室・シングル 1室'
    if nights>0:
        acc=[]
        for k in range(nights):
            if st=='見積中' and k>=1: continue
            h=HOTELS[(i+k)%len(HOTELS)]
            stat='arranged' if st=='確定' and not (i%5==0 and k==nights-1) else 'pending'
            acc.append({'night':k+1,'hotel_name':h[0],'area':h[1],'rooms':rooms,'meals':'2食付（朝・夕）' if k%2==0 else '朝食付','status':stat})
        if st!='見積中' or i%2==0: m['accommodations']=acc
    if st!='見積中':
        drv=[]
        if not (st=='仮押さえ' and i%3==0):
            d1=pick_driver(i,sd,ed)
            if d1: drv.append(d1)
            if n>=4 and d1:
                d2=pick_driver(i+3,sd,ed,(d1,))
                if d2: drv.append(d2+'（交代）')
        m['dispatch']={'drivers':drv,'guide':GUIDES[i%len(GUIDES)] if pax>=20 else None,
            'meeting_point':'那覇クルーズターミナル' if '那覇港' in area else '那覇空港 国際線ターミナル' if '空港' in area or i%2==0 else 'ホテル正面玄関',
            'meeting_at':f'{sd.isoformat()}T{9+i%3:02d}:{"30" if i%2 else "00"}:00+09:00','status':'confirmed' if st=='確定' else 'pending'}
    q=round(pax*n*14500,-4)+ (60000 if nights==0 else 0)
    paid=q if past else {'確定':q//2 if i%3 else q,'仮押さえ':0,'見積中':0}[st]
    m['payment']={'quoted_amount':q,'paid_amount':paid,'due_date':(sd+datetime.timedelta(days=14)).isoformat()}
    who=lambda k:'玉城' if (i+k)%2 else '張'
    other=lambda w:'張' if w=='玉城' else '玉城'
    docs=[]
    if st=='見積中':
        w=who(0); docs.append({'kind':'quote','status':'draft','created_by':w,'checked_by':None,'updated_at':'2026-12-10T10:00:00+09:00'})
    else:
        w=who(0); docs.append({'kind':'quote','status':'sent','created_by':w,'checked_by':other(w),'updated_at':'2026-12-01T10:00:00+09:00'})
        if st=='確定':
            w=who(1); docs.append({'kind':'contract','status':'sent' if i%2 else 'checked','created_by':w,'checked_by':other(w),'updated_at':'2026-12-03T15:00:00+09:00'})
            w=who(2); docs.append({'kind':'instruction','status':'checked' if i%3==0 else 'draft','created_by':w,'checked_by':other(w) if i%3==0 else None,'updated_at':'2026-12-05T11:00:00+09:00'})
            if nights>0:
                w=who(3); docs.append({'kind':'hotel','status':'draft','created_by':w,'checked_by':None,'updated_at':'2026-12-06T09:00:00+09:00'})
            if paid<q:
                w=who(4); docs.append({'kind':'invoice','status':'sent' if i%2 else 'draft','created_by':w,'checked_by':other(w) if i%2 else None,'updated_at':'2026-12-08T13:00:00+09:00'})
    if past:
        docs=[{'kind':k,'status':'sent','created_by':who(j),'checked_by':other(who(j)),'updated_at':(sd-datetime.timedelta(days=10-j)).isoformat()+'T10:00:00+09:00'} for j,k in enumerate(['quote','contract','instruction']+(['hotel'] if nights>0 else [])+['invoice'])]
        for a in m.get('accommodations',[]): a['status']='arranged'
    m['documents']=docs
    BUS=['南風観光バス（サンプル）','美ら島交通（サンプル）','やんばる観光（サンプル）']
    if i%3!=2:
        bst='confirmed' if past or st=='確定' else ('waiting' if st=='仮押さえ' else 'not_contacted')
        m['bus_orders']=[{'id':U(f'bus-{i}'),'company':BUS[i%3],'status':bst,'note':f'配車係 {["比嘉","金城","大城"][i%3]}様 098-000-{1000+i:04d}（サンプル）','updated_at':'2026-12-05T10:00:00+09:00'}]
    if nights>0 and m.get('accommodations'):
        hs=[]
        for a in m['accommodations']:
            if a['hotel_name'] in [h['company'] for h in hs]: continue
            hst='confirmed' if a['status']=='arranged' else 'waiting'
            hs.append({'id':U(f'hotel-{i}-{a["night"]}'),'company':a['hotel_name'],'status':hst,'note':'予約課 098-000-2000（サンプル）','updated_at':'2026-12-04T10:00:00+09:00'})
        m['hotel_orders']=hs
    return m
MAIN_ID=U('trip-main')
trips=[]
for i,(v,s,n,st,title,cust,area,pax,lang) in enumerate(CASES):
    tid=MAIN_ID if i==0 else U(f'trip-{i}')
    sd=base+datetime.timedelta(days=s);ed=sd+datetime.timedelta(days=n-1)
    meta={}
    if i==0:
        meta={'accommodations':[{'night':1,'hotel_name':'ホテル那覇シティ','area':'那覇市','rooms':'ツイン 18室・シングル 2室','meals':'2食付（朝・夕）','status':'arranged'},{'night':2,'hotel_name':'リゾートホテル海風','area':'恩納村','rooms':'ツイン 18室・シングル 2室','meals':'2食付（朝・夕）','status':'arranged'}],
              'dispatch':{'drivers':['比嘉 健','金城 誠（交代）'],'guide':'王 麗（中国語）','meeting_point':'那覇空港 国際線ターミナル','meeting_at':'2026-12-07T10:30:00+09:00','status':'confirmed'},
              'payment':{'quoted_amount':1520000,'paid_amount':760000,'due_date':'2026-12-25'},
              'bus_orders':[{'id':U('bus-main'),'company':'南風観光バス（サンプル）','status':'confirmed','note':'配車係 比嘉様 098-000-1000（サンプル）','updated_at':'2026-11-28T10:00:00+09:00'}],
              'hotel_orders':[{'id':U('hotel-main-1'),'company':'ホテル那覇シティ','status':'confirmed','note':'予約課 098-000-2001（サンプル）','updated_at':'2026-11-27T10:00:00+09:00'},{'id':U('hotel-main-2'),'company':'リゾートホテル海風','status':'confirmed','note':'予約課 098-000-2002（サンプル）','updated_at':'2026-11-27T10:00:00+09:00'}],
              'documents':[{'kind':'quote','status':'sent','created_by':'張','checked_by':'玉城','updated_at':'2026-11-20T10:00:00+09:00'},{'kind':'contract','status':'sent','created_by':'玉城','checked_by':'張','updated_at':'2026-11-25T10:00:00+09:00'},{'kind':'instruction','status':'checked','created_by':'張','checked_by':'玉城','updated_at':'2026-12-04T10:00:00+09:00'},{'kind':'hotel','status':'sent','created_by':'張','checked_by':'玉城','updated_at':'2026-12-02T10:00:00+09:00'},{'kind':'invoice','status':'draft','created_by':'張','checked_by':None,'updated_at':'2026-12-15T10:00:00+09:00'}],
              'routes':[{'day_index':0,'encoded_polyline':R['d1'],'distance_m':15837,'duration_s':3216},{'day_index':1,'encoded_polyline':R['d2'],'distance_m':154893,'duration_s':11782},{'day_index':2,'encoded_polyline':R['d3'],'distance_m':49111,'duration_s':5099}]}
    if i!=0: meta=gen_meta(i,st,sd,n,pax,area)
    trips.append(dict(id=tid,title=title,customer_name=cust,status=ST[st],vehicle_id=vid[v],start_date=sd.isoformat(),end_date=ed.isoformat(),pax=pax,language=lang,area=area,metadata_json=json.dumps(meta,ensure_ascii=False)))
ITEMS=[(0,'10:30','那覇空港 到着・出迎え','中国語ガイド合流','空',26.2063,127.6510),(0,'12:00','昼食（那覇市内）','滞在 1時間',None,None,None),(0,'13:30','首里城公園','滞在 1時間30分','1',26.2172,127.7195),(0,'15:30','国際通り（自由散策）','滞在 2時間','2',26.2155,127.688),(0,'18:30','ホテル那覇シティ 着・夕食','那覇市','宿',26.212,127.680),
(1,'08:30','ホテル出発','那覇市','宿',26.212,127.680),(1,'10:30','沖縄美ら海水族館','滞在 2時間・昼食込み','1',26.6944,127.8779),(1,'14:00','古宇利島','滞在 1時間30分','2',26.706,128.024),(1,'16:30','万座毛','滞在 45分','3',26.505,127.8505),(1,'18:00','リゾートホテル海風 着・夕食','恩納村','宿',26.493,127.838),
(2,'09:00','ホテル出発','恩納村','宿',26.495,127.842),(2,'10:00','アメリカンビレッジ','滞在 1時間30分','1',26.316,127.7575),(2,'12:00','昼食（北谷）','滞在 1時間',None,None,None),(2,'13:30','免税店（おもろまち）','滞在 2時間','2',26.2245,127.6975),(2,'16:30','那覇空港 着・お見送り','国際線ターミナル','空',26.2063,127.651)]
items=[];cnt={}
for j,(d,t,ti,no,pl,la,lo) in enumerate(ITEMS):
    cnt[d]=cnt.get(d,0)+100
    items.append(dict(id=U(f'item-{j}'),trip_id=MAIN_ID,day_index=d,sort_order=cnt[d],time=t,title=ti,note=no,pin_label=pl,lat=la,lng=lo))
def q(v):
    if v is None:return 'NULL'
    if isinstance(v,(int,float)):return str(v)
    return "'"+str(v).replace("'","''")+"'"
L=['-- 0002_seed.sql','-- デモ用のサンプルデータ（沖縄・中華圏インバウンド）。本番では流さないこと。','']
L.append(f"INSERT INTO users (id,name,role,email,created_at) VALUES ({q(U('user-1'))},'張','営業担当','sales@example.com',{q(NOW)});")
for k,name,t,cap,so in VEH:L.append(f"INSERT INTO vehicles (id,name,vehicle_type,capacity,plate_number,sort_order,is_active,metadata_json,created_at,updated_at) VALUES ({q(vid[k])},{q(name)},{q(t)},{cap},NULL,{so},1,'{{}}',{q(NOW)},{q(NOW)});")
for t in trips:L.append(f"INSERT INTO trips (id,title,customer_name,status,vehicle_id,start_date,end_date,pax,language,area,metadata_json,created_at,updated_at) VALUES ({q(t['id'])},{q(t['title'])},{q(t['customer_name'])},{q(t['status'])},{q(t['vehicle_id'])},{q(t['start_date'])},{q(t['end_date'])},{t['pax']},{q(t['language'])},{q(t['area'])},{q(t['metadata_json'])},{q(NOW)},{q(NOW)});")
for it in items:L.append(f"INSERT INTO itinerary_items (id,trip_id,day_index,sort_order,time,title,note,pin_label,lat,lng,metadata_json,created_at,updated_at) VALUES ({q(it['id'])},{q(it['trip_id'])},{it['day_index']},{it['sort_order']},{q(it['time'])},{q(it['title'])},{q(it['note'])},{q(it['pin_label'])},{q(it['lat'])},{q(it['lng'])},'{{}}',{q(NOW)},{q(NOW)});")
open('api/migrations/0002_seed.sql','w').write('\n'.join(L)+'\n')
# frontend sample data (mock mode)
vehicles=[dict(id=vid[k],name=n,vehicle_type=t,capacity=c,sort_order=s) for k,n,t,c,s in VEH]
sd={'vehicles':vehicles,'trips':trips,'items':items}
open('shared/sample-data.json','w').write(json.dumps(sd,ensure_ascii=False))
print(len(L),MAIN_ID)

# ---- 0004: デモ用の社員アカウント（本番では流さないこと） ----
import hashlib, os, base64
def pw_hash(pw, salt):
    dk=hashlib.pbkdf2_hmac('sha256', pw.encode(), salt, 100000)
    b=lambda x: base64.urlsafe_b64encode(x).decode().rstrip('=')
    return f"pbkdf2$100000${b(salt)}${b(dk)}"
A=['-- 0004_seed_auth.sql','-- デモ用の社員アカウント（パスワード demo1234）。本番では流さないこと。','']
A.append(f"UPDATE users SET name='張 偉', employee_code='JSC-0002', last_name='張', first_name='偉', last_name_kana='チョウ', first_name_kana='イ', email='chou@example.com', password_hash={q(pw_hash('demo1234', b'demo-salt-chou01'))} WHERE id={q(U('user-1'))};")
A.append(f"INSERT INTO users (id,name,role,email,employee_code,last_name,first_name,last_name_kana,first_name_kana,password_hash,created_at) VALUES ({q(U('user-2'))},'玉城 太郎','営業部','tamaki@example.com','JSC-0001','玉城','太郎','タマキ','タロウ',{q(pw_hash('demo1234', b'demo-salt-tamaki'))},{q(NOW)});")
open('api/migrations/0004_seed_auth.sql','w').write('\n'.join(A)+'\n')
