import math, json
P=dict(FLOOR=5,STUDY_CAP=10,STUDY_NEW_MAX=7,PRACTICE_CAP=15,FINAL_WEEK_PRACTICE_CAP=20,SPECIAL_CAP=10,
 SIT_SHORT=8,SIT_STD=10,SIT_LONG=12,STUDY_TIME_MULT=1.4,SEC_DEFAULT={'just_starting':75,'slow_simple':60,'conversational':45,'fluent':35,None:60},
 MEDIAN_MIN_SAMPLES=15,TARGET=0.85,DIFF_GAIN=0.8,DIFF_MIN=0.75,DIFF_MAX=1.10,EXIT_SHRINK=0.8,STREAK_GROW=1.05,CAL_SHRINK=0.9,
 F_MIN=0.7,F_MAX=1.15,CATCHUP=1.5,DAILY_MIN=5,RETURN_DAYS=4,RETURN_CAP=6,NEW_CAP=6,NEW_ACTIVITIES=3,NEW_SEEN=20,IRREGULAR_DAYS=4,
 BONUS_SIZE=6,SOFT_MULT=2.5,SOFT_MINUTES=60,BONUS_DISMISS_LIMIT=2,CORE_DAY_MINUTES=40,TAIL_MIN=3,STRUGGLE_FD=0.9)
def clamp(x,a,b): return max(a,min(b,x))
def rnd(x): return int(math.floor(x+0.5))
def compute(i):
    reasons=[]
    final_week='final_week' in i.get('overlays',[])
    returning=('returning' in i.get('overlays',[])) or (i.get('daysSinceLast') or 0)>=P['RETURN_DAYS']
    pool=i['pool']
    if pool<=0: return dict(size=0,kind='none',reasons=['pool_empty'])
    # 0 speed
    sec=i['medianSec'] if (i.get('medianSec') and i.get('samples',0)>=P['MEDIAN_MIN_SAMPLES']) else P['SEC_DEFAULT'][i.get('spoken')]
    if i['mode']=='study': sec*=P['STUDY_TIME_MULT']
    # 1 budget
    remW=max(0,i['W']-i['weekBeforeToday'])
    budget=math.ceil(remW/max(1,i['studyDaysLeft']))
    budget=min(budget,math.ceil(P['CATCHUP']*i['dailyTarget']))
    budget=min(budget,max(P['DAILY_MIN'],math.floor(P['CORE_DAY_MINUTES']*60/sec)))  # core day fits ~40 active minutes; the rest is bonus
    budget=max(budget,P['DAILY_MIN'])
    rem=budget-i['answeredToday']
    if 0<rem<P['TAIL_MIN'] and i['answeredToday']>0: rem=0  # rounding tolerance: a 1-2 question tail counts as met
    if rem<=0:
        if i.get('bonusDismissals',0)>=P['BONUS_DISMISS_LIMIT']: return dict(size=0,kind='none',reasons=['bonus_dismissed'],budget=budget)
        soft=i['answeredToday']>=P['SOFT_MULT']*i['dailyTarget'] or i.get('activeMinutesToday',0)>=P['SOFT_MINUTES']
        s=min(P['BONUS_SIZE'],pool)
        return dict(size=s,kind='bonus',reasons=['bonus'],finishFirst=soft,budget=budget)
    # 2 capacity
    early=i['activities']<P['NEW_ACTIVITIES'] or i['seen']<P['NEW_SEEN']
    stage=i['stage']
    sit=P['SIT_SHORT'] if (stage in ('profile_only','foundation') or i['activities']<P['NEW_ACTIVITIES']) else (P['SIT_LONG'] if (stage in ('rehearsing','ready') or final_week) else P['SIT_STD'])
    timeCap=math.floor(sit*60/sec)
    modeCap=P['STUDY_CAP'] if i['mode']=='study' else (P['FINAL_WEEK_PRACTICE_CAP'] if final_week else P['PRACTICE_CAP'])
    if i.get('special'): modeCap=min(modeCap,P['SPECIAL_CAP'])
    capacity=max(P['FLOOR'],min(timeCap,modeCap))
    binding='time_cap' if timeCap<modeCap and capacity==max(P['FLOOR'],timeCap) else 'mode_cap'
    # 3 difficulty
    s=i['pHat'] if i.get('aHat') is None else 0.5*i['pHat']+0.5*i['aHat']
    fD=clamp(1+P['DIFF_GAIN']*(s-P['TARGET']),P['DIFF_MIN'],P['DIFF_MAX'])
    # 4 behaviour
    fE=P['EXIT_SHRINK'] if i.get('earlyExits',0)>=2 else (P['STREAK_GROW'] if i.get('completedStreak',0)>=5 else 1.0)
    fC=P['CAL_SHRINK'] if (i.get('calibration')=='self_higher' and i['mode']=='practice') else 1.0
    F=clamp(fD*fE*fC,P['F_MIN'],P['F_MAX'])
    hard=[capacity,pool]
    if returning: hard.append(P['RETURN_CAP']); reasons.append('warmup')
    if early: hard.append(P['NEW_CAP']); reasons.append('new_learner')
    if i.get('activeDays14',14)<P['IRREGULAR_DAYS'] and not early: hard.append(max(P['FLOOR'],math.ceil(i['dailyTarget']/2))); reasons.append('short_habit')
    upper=min(hard)
    # 5 split
    sets=math.ceil(rem/capacity); base=math.ceil(rem/sets)
    raw=rnd(base*F)
    size=clamp(raw,min(P['FLOOR'],pool),upper)
    size=min(size,max(rem,min(P['FLOOR'],pool)))  # never overshoot the day except to reach the floor
    if fD<P['STRUGGLE_FD']: reasons.append('struggling')
    if fE<1: reasons.append('early_exits')
    if final_week and i['mode']=='practice': reasons.append('final_week')
    if size==pool and pool<base: reasons.append('pool_limit')
    if binding=='time_cap' and timeCap<P['FLOOR']: reasons.append('time_cap')
    reasons.append('weekly_share')
    return dict(size=size,kind='core',setsToday=sets,budget=budget,remaining=rem,capacity=capacity,timeCap=timeCap,modeCap=modeCap,
                sec=round(sec),sit=sit,s=round(s,3),fD=round(fD,3),F=round(F,3),base=base,reasons=reasons)
def day(i,perf=None):
    """simulate a day of consecutive core sets"""
    out=[];j=dict(i)
    for _ in range(20):
        r=compute(j)
        if r['kind']!='core': break
        out.append(r['size']); j['answeredToday']+=r['size']; j['activities']+=1; j['daysSinceLast']=0; j['overlays']=[o for o in j.get('overlays',[]) if o!='returning']
    return out
G={
'new_fluent':dict(label='New learner, fluent, 1–3 months',mode='practice',W=25,weekBeforeToday=0,studyDaysLeft=5,dailyTarget=5,answeredToday=0,stage='foundation',activities=0,seen=0,spoken='fluent',pHat=0.35,pool=100),
'slow_1month_study':dict(label='Slow speaker, interview in 1 month, Study',mode='study',W=70,weekBeforeToday=0,studyDaysLeft=5,dailyTarget=14,answeredToday=0,stage='foundation',activities=6,seen=30,spoken='just_starting',pHat=0.6,aHat=0.8,pool=70,activeDays14=8),
'struggling':dict(label='Struggling, 1–3 months, Practice',mode='practice',W=50,weekBeforeToday=20,studyDaysLeft=3,dailyTarget=10,answeredToday=0,stage='building',activities=20,seen=60,spoken='conversational',medianSec=48,samples=80,pHat=0.6,aHat=0.64,pool=40,activeDays14=9),
'final_week':dict(label='Final week, confident, Practice',mode='practice',W=150,weekBeforeToday=60,studyDaysLeft=3,dailyTarget=30,answeredToday=0,stage='rehearsing',overlays=['final_week'],activities=40,seen=100,spoken='fluent',medianSec=40,samples=300,pHat=0.88,aHat=0.92,completedStreak=6,pool=100,activeDays14=12),
'returning':dict(label='Back after 6 days',mode='practice',W=25,weekBeforeToday=0,studyDaysLeft=4,dailyTarget=5,answeredToday=0,stage='building',activities=15,seen=50,spoken='conversational',medianSec=45,samples=60,pHat=0.7,aHat=0.8,daysSinceLast=6,pool=30,activeDays14=5),
'special_list':dict(label='65/20 special list (20 questions)',mode='practice',W=20,weekBeforeToday=0,studyDaysLeft=5,dailyTarget=5,answeredToday=0,stage='building',activities=8,seen=20,spoken='slow_simple',special=True,pHat=0.75,aHat=0.8,pool=20,activeDays14=6),
'budget_met':dict(label='Daily budget met by 11 am',mode='practice',W=25,weekBeforeToday=10,studyDaysLeft=3,dailyTarget=5,answeredToday=6,stage='building',activities=10,seen=40,spoken='fluent',pHat=0.8,pool=40),
'soft_guidance':dict(label='Very active day (past 2.5× daily target)',mode='practice',W=25,weekBeforeToday=20,studyDaysLeft=3,dailyTarget=5,answeredToday=14,stage='building',activities=12,seen=40,spoken='fluent',pHat=0.8,pool=40),
}
if __name__=='__main__':
    res={}
    for k,v in G.items():
        r=compute(v); d=day(v); res[k]=dict(first=r,day=d)
        print(k, '| size',r['size'],r['kind'],'| day',d,'|',{x:r.get(x) for x in ('budget','capacity','timeCap','sec','s','F','reasons','finishFirst')})
    json.dump(res,open('/tmp/gen3/golden.json','w'),indent=1,default=str)
