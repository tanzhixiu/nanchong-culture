/* ==========================================================================
   德乡仪陇 · 智能化增强层 (nc-intel v1.0)  —— 纯前端 / 离线 / 无网络请求
   1) 导览助手：本地知识库 + 关键词意图匹配（可替换为真实模型接口，见最下方注释）
   2) 行程生成器：确定性规则引擎，输出可复算
   3) 无障碍：语音合成朗读、暖光护眼、减弱动效、跳转链接
   4) 命令面板：Ctrl / ⌘ + K
   数据边界：所有个人数据（献花、留言、偏好、浏览记录）只写 localStorage，不上传。
   ========================================================================== */
(function () {
  'use strict';

  var doc = document;
  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
  function on(el, ev, fn) { if (el) el.addEventListener(ev, fn); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function clock(min) { return pad(Math.floor(min / 60)) + ':' + pad(min % 60); }

  var Store = {
    get: function (k, d) {
      try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
    }
  };

  /* ------------------------------------------------------------------ 语音 */
  var Speech = (function () {
    var synth = window.speechSynthesis;
    var voice = null;
    function pick() {
      if (!synth || !synth.getVoices) return;
      var list = synth.getVoices() || [];
      for (var i = 0; i < list.length; i++) {
        var l = (list[i].lang || '') + ' ' + (list[i].name || '');
        if (/zh[-_]?CN|Chinese|中文|普通话|Mandarin/i.test(l)) { voice = list[i]; return; }
      }
    }
    if (synth) {
      pick();
      if (synth.addEventListener) synth.addEventListener('voiceschanged', pick);
    }
    return {
      supported: !!synth && typeof window.SpeechSynthesisUtterance === 'function',
      speak: function (text, done) {
        if (!this.supported) return false;
        try { synth.cancel(); } catch (e) {}
        var parts = String(text).replace(/\s+/g, ' ').match(/[^。！？；]{1,110}[。！？；]?/g) || [];
        parts = parts.filter(function (p) { return p.replace(/[\s。！？；]/g, '').length > 0; });
        if (!parts.length) return false;
        parts.forEach(function (p, i) {
          var u = new window.SpeechSynthesisUtterance(p);
          u.lang = 'zh-CN';
          if (voice) u.voice = voice;
          u.rate = 1; u.pitch = 1;
          if (i === parts.length - 1 && done) u.onend = done;
          synth.speak(u);
        });
        return true;
      },
      stop: function () { if (this.supported) { try { synth.cancel(); } catch (e) {} } }
    };
  })();

  /* ------------------------------------------------------ 知识库（意图 + 答案） */
  var KB = [
    {
      k: ['开放时间', '几点', '门票', '免费', '闭馆', '营业', '票价', '预约', '开放'],
      a: '朱德同志故居纪念馆**免费开放**，常规时间 9:00—17:00，**周一闭馆检修**，遇特殊情况以景区当日公告为准。\n\n景区本身是开放式景区：核心区内仍有 5 个村（社区）、5000 多名村民生活，没有“一张大门票管全部”的说法，各场馆按自己的公告执行。\n\n团队或研学建议提前一天向景区确认讲解场次。',
      src: '本站 · 第柒章 游览提示'
    },
    {
      k: ['怎么去', '交通', '自驾', '包车', '坐车', '位置', '在哪', '地址', '停车', '怎么走', '高铁', '飞机'],
      a: '景区在**四川省南充市仪陇县马鞍镇**琳琅山下，导航搜“朱德故里琳琅山景区”。\n\n- 自驾或包车最省心；山区弯道多、多雾，务必减速慢行。\n- 景区内有观光车代步，景点之间步行距离不短，建议穿防滑鞋。\n- 公共交通班次随季节调整，出发前请以导航软件和当地客运站的实时信息为准——我不会编造班次时刻。',
      src: '本站 · 第柒章'
    },
    {
      k: ['朱德故里', '看什么', '故居', '纪念馆', '值得', '景点', '展厅', '四方田', '诞生地', '雕像'],
      a: '一条完整的成长线索，14 处纪念地，核心看四处：\n\n1. **朱德同志故居**：川北民居三合院，瓦房与草房相间、土墙与板壁混缀。他九岁迁入，在这里生活了十四年；堂屋门楣是郭沫若题写的“朱德同志旧居”匾额。\n2. **朱德同志故居纪念馆**：馆名由邓小平题写，馆前广场矗立 4.2 米高的汉白玉雕像，五个展厅。\n3. **诞生地**与**琳琅井**：井是他少年时亲手挖的，解决了乡邻饮水。\n4. **四方田**：纪念馆前那片田，仍按季节种着庄稼。\n\n屋里摆着笨重的农具、旧木桌与床铺——比任何解说词都更有说服力。',
      src: '本站 · 第壹章'
    },
    {
      k: ['琳琅山', '五角星', '山形', '轿顶山', '锤镰石', '植被', '关刀山', '感恩湖', '航拍'],
      a: '从空中俯瞰，五条山脊向四周舒展，围出一枚天然的五角星，植被覆盖率 **92.6%**。\n\n山里还有锤镰石（状如党徽）、轿顶山（形似官帽）、关刀山与感恩湖，以及朱德父母墓和少年求学的小路。\n\n景区以“原生态、开放式”闻名：没有搬迁一户农家。如果要飞无人机，先向景区报备，别让机器惊了稻田和村民。',
      src: '本站 · 第叁章'
    },
    {
      k: ['客家', '丁氏庄园', '丁家', '围屋', '客博园', '水席', '九大碗', '湖广填四川'],
      a: '明末清初“湖广填四川”，客家先民从粤、闽、赣迁来。三百年繁衍，仪陇已有三十余万客家人，分布于以马鞍镇为中心的 29 个乡镇，是西南地区第二大客家人聚集地。\n\n山南的**丁氏庄园**由清末民初首富丁氏四兄弟修建：占地 6800 平方米、房屋 108 间，院内有戏楼绣花楼，院外有碉堡护城河，被称为“川北第一庄”。\n\n山北的朱家，曾是丁家的佃户。一山两面，豪奢与贫寒相对——这是读懂那个时代最直观的一课。',
      src: '本站 · 第叁章'
    },
    {
      k: ['非遗', '大木偶', '木偶', '灯戏', '皮影', '剪纸', '名录', '国家级', '金花'],
      a: '南充全市有 2 个项目列入联合国教科文组织非遗名录，国家级 6 项、省级 43 项、市级 118 项；仪陇的川北大木偶、仪陇剪纸都在其中。\n\n**四朵金花**\n1. 川北大木偶（国家级，2006 第一批）：三百余年历史，全世界唯一保存下来的大木偶艺术；2018 年平昌冬奥会“北京 8 分钟”的“熊猫队长”就由它演化而来。\n2. 川北灯戏（国家级，2006）：旧时舞台四周挂油灯照明，故名“灯戏”，核心是“丑扮灯”，无丑不成戏。\n3. 川北皮影（国家级，2008）：吸收蜀绣审美、借鉴剪纸造型；2011 年随中国皮影戏列入人类非遗名录。\n4. 仪陇剪纸（省级）：粗中见细，讲究“千剪不断、万剪不落”。\n\n另有保宁醋传统酿造技艺与阆中丝毯织造技艺。',
      src: '本站 · 第肆章'
    },
    {
      k: ['张思德', '两德', '为人民服务', '班长', '谷娃子', '韩家湾', '思德'],
      a: '1915 年谷雨生于思德镇韩家湾村，乳名“谷娃子”；七个月丧母，靠乡邻的“百家米”喂活；二十岁随红四方面军长征，三过雪山、两过草地。\n\n1944 年 9 月 5 日，安塞石峡峪的炭窑在雨中崩塌，他把战友白满苍推出窑口，自己留在里面，二十九岁。四天后，延安枣园的一场追悼会上，毛泽东的即席讲话后来题为《为人民服务》。\n\n朱德生于马鞍镇，张思德生于思德镇——仪陇因此被称为“两德故里”。',
      src: '本站 · 第贰章'
    },
    {
      k: ['阆中', '古城', '张飞', '保宁醋', '丝毯', '春节', '四大古城'],
      a: '嘉陵江在阆中拐出一道温柔的弧线，把古城抱住。它被称为春节文化之源，与丽江、平遥、歙县并称中国四大古城。\n\n张飞在此镇守七年；保宁醋色红棕、酸味柔和、醇香回甜，阆中人甚至把它当饮料喝——“醋当饮料卖”是阆中八大怪之一。\n\n从仪陇到阆中车程约一个多小时，适合排进第二天。',
      src: '本站 · 首屏与第伍章'
    },
    {
      k: ['吃', '美食', '米粉', '凉粉', '锅盔', '小吃', '牛肉', '早饭', '好吃', '推荐吃', '饭'],
      a: '川北的味道不精致，但极有主张：\n\n- **南充米粉**：细白鲜粉一烫即起，牛肉、肥肠或鸡杂臊子，再添一勺红油。南充人的清晨，从“老板，二两牛肉粉，多海椒”开始。\n- **川北凉粉**：豌豆粉慢火熬制，二十四道手工工序，红油蒜水花椒面层层叠加，先香后辣、末了回甘。\n- **锅盔 · 灌凉粉**：先烙后烤，二次烘干才够酥；方锅盔薄脆、圆锅盔绵实。沿边划口，灌进拌好红油蒜水的川北凉粉，南充人叫“锅盔灌凉粉”，素的可夹三丝，荤的可夹卤肉耳片。也有土吃法：掰碎泡进红油米粉里吸汤。\n- **张飞牛肉**：外黑内红、肉质紧实，切片蘸干辣椒面，真空装适合带走。\n- **客家水席（九大碗）**：景区内民宿与慢食餐厅都能吃到。',
      src: '本站 · 第伍章；南充市人民政府“地方风味”'
    },
    {
      k: ['半天', '一日', '一天', '两天', '两日', '够不够', '怎么安排', '行程', '路线', '几小时', '时间'],
      a: '按时间有三条成熟路线：\n\n- **半日 · 红色精华线（约 3 小时）**：游客中心 → 纪念馆五个展厅 → 故居与四方田 → 琳琅井、诞生地。\n- **一日 · 红色 + 客家线（约 6 小时）**：上午纪念馆与故居，中午客家水席，下午丁氏庄园与客博园。\n- **两日 · 仪陇 + 阆中线**：第一天朱德故里全域，第二天阆中古城（可选中天楼、张飞庙）。\n\n本站下方的「智能行程生成器」可以按钟点直接排给你，比读攻略快。',
      src: '本站 · 第柒章'
    },
    {
      k: ['140', '周年', '诞辰', '纪念', '华诞', '2026', '座谈会'],
      a: '朱德生于 1886 年 12 月 1 日，**2026 年 12 月 1 日是诞辰 140 周年**。当天中共中央在人民大会堂举行座谈会。\n\n官方评价是：伟大的马克思主义者，伟大的无产阶级革命家、政治家、军事家，中国人民解放军的主要缔造者之一，中华人民共和国的开国元勋，党的第一代中央领导集体的重要成员。\n\n本页顶部的「纪念 140 周年」专题里有四个关键节点，也可以云端献花、留一句话。',
      src: '新华社 / 人民网 2026-12-01 报道 + 本站专题'
    },
    {
      k: ['研学', '学生', '孩子', '亲子', '团队', '集体', '学校', '实践', '带娃'],
      a: '给团队和孩子的建议：\n\n- **研学线**：大木偶剧院看偶学偶 → 仪陇剪纸动手剪一张 → 六合丝博园看一根丝如何成绸。\n- **亲子**：剪纸和木偶最受欢迎；纪念馆五个展厅对低龄孩子信息量偏大，挑两个展厅精看更有效。\n- **学生团队**：纪念馆广场与张思德纪念馆广场都是现场教学点，可提前预约讲解。',
      src: '本站 · 第柒章'
    },
    {
      k: ['老人', '长辈', '腿脚', '体力', '无障碍', '轮椅', '累', '台阶', '坡'],
      a: '陪长辈可以更从容：\n\n- 景区有观光车，核心景点之间尽量用车代步，减少步行。\n- 石阶雨后湿滑，防滑鞋比什么都重要。\n- 山区多雾、早晚温差大，秋冬记得加一件外套；纪念馆内可以坐下休息。\n- 只有半日时间，优先纪念馆 + 故居两处，信息量最集中。',
      src: '本站 · 第柒章 游览提示'
    },
    {
      k: ['天气', '雾', '下雨', '安全', '防滑', '落石', '注意', '危险'],
      a: '三条现场提示：\n\n1. 山区多雾，自驾注意弯道与落石，雾天开雾灯、别抢道。\n2. 雨后石阶湿滑，穿防滑鞋，别为了拍照站到田埂外侧。\n3. 这是开放式景区，核心区仍有村民居住，请勿进入私人院落与农田。',
      src: '本站 · 第柒章 游览提示'
    },
    {
      k: ['你是谁', '本站', '作者', '制作', '课程', '作业', '网站', '介绍一下', '你能做什么', '功能', '怎么用', '帮助'],
      a: '我是这个页面内置的导览助手，跑在你自己的浏览器里：一个本地知识库加一层规则引擎，不联网、不上传，也不会替你下单或付款。\n\n我能做四件事：\n1. 回答景区、非遗、路线与 140 周年专题的常见问题；\n2. 用「智能行程生成器」按你的时间和兴趣排路线；\n3. 把任意章节朗读出来；\n4. 按 Ctrl / ⌘ + K 打开命令面板，直接跳到某一章。\n\n本站是“仪陇红色文化”Web 前端课程作品，制作人谭之秀。',
      src: '本站说明'
    },
    {
      k: ['献花', '留言', '纪念互动', '写一句', '寄语'],
      a: '在「纪念 140 周年」专题底部有纪念互动：\n\n- **云端献花**：每日一次，花枝从页面上落下；\n- **留言**：不超过 60 字，提交后立刻出现在下方列表。\n\n两者都只写入你本机浏览器的 localStorage，清理浏览器数据就会消失。',
      src: '本站 · 纪念专题'
    },
    {
      k: ['票价', '门票价格', '多少钱', '费用', '免票', '讲解费', '收费', '要不要钱', '学生票'],
      a: '核心景点**免费开放**：朱德同志故居纪念馆、朱德故居、张思德纪念馆等核心场馆均实行免费开放，并提供定制化讲解服务。\n\n需要另外付费的是观光车、定制讲解、演艺等衍生服务，价格以现场公示牌为准。纪念馆 9:00—17:00，周一闭馆检修。\n\n免费与优惠政策每年都会调整，我不给你一个可能过期的报价——出发前看景区公告和购票页最稳。',
      src: '四川省文旅厅 2026-04 / 四川广播电视台 2026-05'
    },
    {
      k: ['高铁', '动车', '马鞍站', '仪陇站', '巴南高铁', '火车', '12306'],
      a: '巴南高铁 2024 年 6 月开通，仪陇有两个站：**马鞍站**（马鞍镇，离景区最近）和**仪陇站**（县城）。\n\n- 马鞍站：出站有景区接驳车，最快约 15 分钟到景区大门口；站前每日到发列车约 10 趟。\n- 仪陇站：到县城德园景区（张思德纪念馆）约 5—10 分钟车程，9 路公交可直达。\n- 成都东 → 马鞍最快约 2 小时 40 分，南充 → 马鞍约 55 分钟。\n\n车次与接驳时刻以 12306 和站前公告为准。',
      src: '四川在线 2024-06-28 / 人民铁道 2024-08'
    },
    {
      k: ['大巴', '汽车站', '客运', '班车', '南充客运站', '马鞍汽车站'],
      a: '南充客运站有发往**仪陇马鞍汽车站**的班车，票面约 54 元，班次集中在上午 7:30 前后、12:40、16:30 左右。\n\n重庆江北机场也开通过到马鞍的客运班线（约 105 元、每日数班），但这是较早的信息，出行前请再核实一次。\n\n大巴到的是马鞍镇，离景区大门还有一段路，可打车或换乘接驳车。',
      src: '携程班次数据 2026-12-15 / 重庆日报'
    },
    {
      k: ['住宿', '民宿', '住哪', '酒店', '过夜', '德乡慢村', '客栈'],
      a: '景区里就能住下：**德乡慢村**一带由村民院落改成民宿，**客家民宿博览园**也有成规模的住宿。\n\n景区有 294 户村民以土地入股、资产托管方式加入民宿农家乐合作社，“旺季不涨价”是当地的价格诚信承诺。\n\n房型与价格随季节波动很大，建议按你的出行日期在常用平台上比价，别只看固定报价。',
      src: '本站第叁章 / 金台资讯 2026-09'
    },
    {
      k: ['条例', '保护条例', '立法', '法规', '保护红线', '三级保护'],
      a: '《南充市朱德纪念地保护条例》自 **2026 年 12 月 1 日**起施行，共 26 条，把马鞍镇琳琅山、轿顶山区域内的故居、遗址、纪念场馆、雕塑划为一级、二级、三级保护区：一级严格保护，二级限制建设，三级控制建设、保持原有地形地貌与山水格局。\n\n条例同时明确支持村集体和群众在保护红线内发展文旅、生态产业，让保护成果与民生改善绑在一起。',
      src: '川观新闻 2026-11-23'
    },
    {
      k: ['研学线路', '两天一晚', '军事博览园', '金粟书岩', '客家民宿博览园', '八大节点'],
      a: '省级红色主题研学线路（南充唯一入选）：两天一晚、约 120 公里，串起 8 个节点——张思德纪念馆 → 金粟书岩 → 朱德铜像纪念园 → 朱德同志故居纪念馆 → 朱德故居 → 客家民宿博览园 → 丁氏庄园 → 军事博览园。\n\n景区日接待能力 1.2 万人次，核心景点免费，讲解可定制。',
      src: '四川广播电视台 2026-05'
    }
  ];

  var CHIPS = ['开放时间?', '半天够不够?', '140 周年', '怎么去?', '非遗四朵金花'];
  var FALLBACK = '这个问题我的本地知识库还没覆盖到。换个说法，或者点下面的快捷问题试试。\n\n能问的方向：门票与开放时间、交通与自驾、故居与纪念馆、琳琅山、客家与丁氏庄园、非遗、张思德、阆中、美食、路线、140 周年纪念。';

  function normalize(s) {
    return String(s).toLowerCase().replace(/[\s，。！？、；：""''（）()《》〈〉·\-—~!?,.\/\\]/g, '');
  }
  function ask(raw) {
    var q = normalize(raw);
    if (!q) return { text: FALLBACK, chips: CHIPS, src: '本地知识库' };
    var best = null, bestScore = 0;
    KB.forEach(function (e) {
      var score = 0;
      e.k.forEach(function (key) {
        var nk = normalize(key);
        if (nk && q.indexOf(nk) > -1) score += nk.length * 2;
      });
      if (score > bestScore) { bestScore = score; best = e; }
    });
    if (best && bestScore >= 4) return { text: best.a, chips: CHIPS, src: best.src };
    return { text: FALLBACK, chips: CHIPS, src: '本地知识库' };
  }
  function fmt(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .split(/\n{2,}/)
      .map(function (p) { return '<p>' + p.replace(/\n/g, '<br>') + '</p>'; })
      .join('');
  }

  /* ------------------------------------------------------------ 章节索引 */
  function sections() {
    var list = [];
    var hero = $('#hero');
    if (hero) list.push({ el: hero, label: '首屏 · 元帅故里' });
    var zd = $('#zd140');
    if (zd) list.push({ el: zd, label: '纪念 · 140 周年' });
    $$('main .section').forEach(function (s) {
      var t = $('.sec-title', s);
      var label = t ? t.textContent.replace(/\s+/g, '').replace(/^[壹贰叁肆伍陆柒捌玖拾]+/, '') : '';
      label = (label || '正文').split('：')[0].replace(/[：:，,]$/, '');
      list.push({ el: s, label: label.slice(0, 12) });
    });
    var pl = $('#planner');
    if (pl) list.push({ el: pl, label: '智能行程生成' });
    return list;
  }
  var SEC = sections();
  var curSec = SEC.length ? SEC[0] : null;

  function goTo(item) {
    if (!item || !item.el) return;
    item.el.scrollIntoView({ behavior: (doc.documentElement.getAttribute('data-nc-calm') === 'on' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'start' });
  }

  /* ------------------------------------------------------------ 助手面板 */
  var aiPanel = $('#aiPanel'), aiLog = $('#aiLog'), aiChips = $('#aiChips'), aiInput = $('#aiInput');
  var lastFocus = null;

  function msg(role, html, src) {
    var div = doc.createElement('div');
    div.className = 'ai-msg ' + role;
    div.innerHTML = html + (src ? '<span class="src">来源：' + esc(src) + '</span>' : '');
    aiLog.appendChild(div);
    aiLog.scrollTop = aiLog.scrollHeight;
    return div;
  }
  function setChips(list) {
    aiChips.innerHTML = '';
    (list || []).forEach(function (c) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.textContent = c;
      on(b, 'click', function () { submit(c); });
      aiChips.appendChild(b);
    });
  }
  function submit(text) {
    var q = String(text || '').trim();
    if (!q) return;
    msg('me', '<p>' + esc(q) + '</p>');
    var r = ask(q);
    msg('bot', fmt(r.text), r.src);
    setChips(r.chips);
    aiInput.value = '';
  }
  function openPanel() {
    if (!aiPanel || !aiPanel.hidden) return;
    lastFocus = doc.activeElement;
    aiPanel.hidden = false;
    var fab = $('#aiFab'); if (fab) fab.setAttribute('aria-expanded', 'true');
    var trig = $('.ai-trigger'); if (trig) trig.setAttribute('aria-expanded', 'true');
    if (!aiLog.childElementCount) {
      msg('bot', fmt('你好，我是这个页面的导览助手。\n\n问开放时间、怎么去、半天够不够、非遗有哪些都可以；也可以让我按你的时间排一条路线。所有回答都来自本页的本地知识库，不联网。'), '本地知识库 · 离线');
      setChips(CHIPS);
    }
    var unseen = SEC.filter(function (s) { return !seen[s.label] && s !== curSec; })[0];
    if (unseen && aiLog.childElementCount < 4) {
      aiLog.appendChild(buildHint(unseen));
      aiLog.scrollTop = aiLog.scrollHeight;
    }
    setTimeout(function () { aiInput.focus(); }, 60);
  }
  function buildHint(sec) {
    var div = doc.createElement('div');
    div.className = 'ai-msg bot';
    div.innerHTML = '<p>你还没翻到「' + esc(sec.label.replace(/^纪念 · /, '')) + '」，要不要我带你过去？</p>';
    var b = doc.createElement('button');
    b.type = 'button';
    b.className = 'pl-chip';
    b.style.marginTop = '10px';
    b.textContent = '带我去 →';
    on(b, 'click', function () { goTo(sec); closePanel(); });
    div.appendChild(b);
    return div;
  }
  function closePanel() {
    if (!aiPanel || aiPanel.hidden) return;
    aiPanel.hidden = true;
    var fab = $('#aiFab'); if (fab) fab.setAttribute('aria-expanded', 'false');
    var trig = $('.ai-trigger'); if (trig) trig.setAttribute('aria-expanded', 'false');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  on($('#aiFab'), 'click', openPanel);
  on($('.ai-trigger'), 'click', openPanel);
  on($('#aiClose'), 'click', closePanel);
  on($('#aiForm'), 'submit', function (e) { e.preventDefault(); submit(aiInput.value); });

  /* 语音提问（仅浏览器支持时出现） */
  (function () {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    var mic = $('#aiMic');
    if (!SR || !mic) return;
    var rec = null, working = false;
    mic.hidden = false;
    on(mic, 'click', function () {
      if (working) { try { rec.stop(); } catch (e) {} return; }
      rec = new SR();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      working = true;
      mic.setAttribute('aria-label', '正在听，请说话');
      rec.onresult = function (ev) {
        var t = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : '';
        if (t) submit(t);
      };
      rec.onerror = function () { msg('bot', fmt('麦克风没听清，或者浏览器没有授予录音权限。你可以直接打字问我。'), '浏览器语音识别'); };
      rec.onend = function () { working = false; mic.setAttribute('aria-label', '语音提问'); };
      try { rec.start(); } catch (e) { working = false; }
    });
  })();

  /* ------------------------------------------------------- 纪念专题：献花 / 留言 */
  (function () {
    var btn = $('#zfBtn'), txt = $('#zfBtnTxt'), count = $('#zfCount'), stage = $('#zfStage');
    var data = Store.get('nc-flowers', { last: '', total: 0 });
    function render() {
      if (data.last === dayKey()) {
        if (btn) btn.disabled = true;
        if (txt) txt.textContent = '今日已献';
      }
      if (count) count.textContent = data.total > 0 ? '本机已献 ' + data.total + ' 枝，最近一次 ' + data.last : '还没有献花记录';
    }
    render();
    on(btn, 'click', function () {
      if (btn.disabled) return;
      data.total += 1;
      data.last = dayKey();
      Store.set('nc-flowers', data);
      render();
      if (stage) {
        for (var i = 0; i < 7; i++) {
          (function (i) {
            var p = doc.createElement('span');
            p.className = 'zf-petal';
            p.textContent = '❀';
            p.style.left = (12 + Math.random() * 70) + '%';
            p.style.animationDelay = (i * 90) + 'ms';
            p.style.color = ['#c8a24a', '#a83a2d', '#e6d3a0'][i % 3];
            stage.appendChild(p);
            setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 2600);
          })(i);
        }
      }
    });

    var form = $('#znForm'), area = $('#znText'), list = $('#znList'), empty = $('#znEmpty'), tip = $('#znTip');
    var notes = Store.get('nc-notes', []);
    function renderNotes() {
      if (!list) return;
      list.innerHTML = '';
      notes.slice().reverse().forEach(function (n) {
        var li = doc.createElement('li');
        li.innerHTML = esc(n.t) + '<time>' + esc(n.d) + '</time>';
        list.appendChild(li);
      });
      if (empty) empty.hidden = notes.length > 0;
    }
    renderNotes();
    on(form, 'submit', function (e) {
      e.preventDefault();
      var v = (area.value || '').trim();
      if (v.length < 2) { if (tip) tip.textContent = '至少写两个字吧'; area.focus(); return; }
      notes.push({ t: v.slice(0, 60), d: new Date().toLocaleString('zh-CN', { hour12: false }) });
      if (notes.length > 50) notes = notes.slice(-50);
      var ok = Store.set('nc-notes', notes);
      area.value = '';
      renderNotes();
      if (tip) tip.textContent = ok ? '已留在本机 · 清理浏览器数据会一并清除' : '浏览器禁止了本地存储，留言只在本次会话有效';
    });
  })();

  /* --------------------------------------------------------- 智能行程生成器 */
  var PLAN = {
    dur: '一日',
    interest: ['红色历史'],
    who: '独自'
  };
  var POOL = {
    center: { n: '游客中心 · 石牌坊', m: 20, d: '穿过“朱德故里琳琅山景区”石牌坊，领一份纸质导览图，确认当日讲解场次。' },
    museum: { n: '朱德同志故居纪念馆', m: 70, d: '五个展厅串起 1886—1976；馆前 4.2 米汉白玉雕像，馆名由邓小平题写。' },
    house: { n: '朱德故居与四方田', m: 45, d: '川北三合院里还摆着农具与旧木床，出门就是纪念馆前的四方田。' },
    well: { n: '琳琅井与诞生地', m: 25, d: '少年朱德亲手挖的井，乡邻的饮水从这里开始；旁边是诞生地石碑。' },
    star: { n: '琳琅山五角星观景', m: 50, d: '五条山脊围出一枚天然五角星，植被覆盖率 92.6%，适合慢走与拍照。' },
    ding: { n: '丁氏庄园与客博园', m: 75, d: '6800 平方米、108 间房，戏楼、绣花楼、碉堡与护城河；山南丁家，山北朱家。' },
    food: { n: '客家水席 · 九大碗', m: 60, d: '景区内民宿与慢食餐厅可预订，一桌九碗是客家人的待客规格。' },
    feiyi: { n: '大木偶剧院 / 仪陇剪纸体验', m: 60, d: '看偶、学偶，再亲手剪一张“千剪不断”的红纸（需车程，建议先电话确认场次）。' },
    zhangside: { n: '张思德故里 · 德园', m: 90, d: '思德镇韩家湾村的土屋与县城德园景区的纪念馆，一句话的来历在这里讲完。' },
    langzhong: { n: '阆中古城', m: 240, d: '嘉陵江抱住的千年古城，中天楼与张飞庙；返程带一份张飞牛肉。' },
    lunch: { n: '午餐 · 米粉、锅盔或客家九大碗', m: 50, d: '南充米粉是本地人的默认选项，配一个锅盔灌凉粉最地道；想吃得正式一点就点九大碗。' }
  };

  function readState() {
    var s = { dur: '一日', interest: [], who: '独自' };
    $$('[data-pl]').forEach(function (wrap) {
      var key = wrap.getAttribute('data-pl');
      var on = $$('.pl-chip[aria-pressed="true"]', wrap).map(function (b) { return b.getAttribute('data-v'); });
      if (key === 'interest') s.interest = on;
      else s[key] = on[0] || (key === 'dur' ? '一日' : '独自');
    });
    return s;
  }

  function buildPlan(s) {
    var budget = s.dur === '半日' ? 180 : (s.dur === '一日' ? 360 : 600);
    var has = function (x) { return s.interest.indexOf(x) > -1; };
    var order = ['center', 'museum', 'house', 'well', 'star', 'ding', 'lunch', 'food', 'feiyi'];
    var want = {};
    want.center = want.museum = want.house = true;
    if (s.dur !== '半日') { want.well = true; }
    if (has('自然山水')) want.star = true;
    if (has('客家民俗') || s.dur !== '半日') want.ding = true;
    if (has('非遗体验')) want.feiyi = true;
    if (has('美食风物')) want.food = true;
    if (s.dur !== '半日' && !want.food) want.lunch = true;
    if (s.dur === '半日') { want.star = false; want.ding = false; want.feiyi = false; want.food = false; want.lunch = false; want.well = true; }

    var picks = [], used = 0;
    order.forEach(function (id) {
      if (!want[id]) return;
      var it = POOL[id];
      if (!it) return;
      var extra = picks.length === 0 ? 0 : 10; /* 景点间转场时间 */
      if (used + it.m + extra > budget) return;
      used += it.m + extra;
      picks.push({ id: id, n: it.n, m: it.m, d: it.d });
    });

    var day2 = null;
    if (s.dur === '两日') {
      day2 = [POOL.zhangside, POOL.langzhong].map(function (it) { return { n: it.n, m: it.m, d: it.d }; });
    }

    /* 说明为什么这样排 */
    var why = [];
    why.push('时长定为「' + s.dur + '」，可支配约 ' + (budget / 60) + ' 小时，因此路线只保留能在剩余时间里走完的点，不留“看一眼就跑”的打卡位。');
    var extraNames = picks.filter(function (p) {
      return ['star', 'ding', 'feiyi', 'food', 'lunch'].indexOf(p.id) > -1;
    }).map(function (p) { return p.n; });
    why.push('兴趣为「' + (s.interest.join('、') || '未选') + '」，据此加入：' + (extraNames.join('、') || '红色主线') + '。');
    why.push('同行人是「' + s.who + '」，所以节奏与提示按这个身份调整。');
    if (s.dur === '两日') why.push('第二天把县城的张思德故里与阆中古城串起来，避免第一天在山区来回折返。');

    var note = {
      '长辈': '观光车代步为主，石阶雨后湿滑请穿防滑鞋；山区多雾，返程别赶夜路。',
      '亲子': '剪纸与木偶最受孩子欢迎；纪念馆五个展厅建议挑两个精看，别硬撑全程。',
      '学生团队': '纪念馆广场与张思德纪念馆广场可作现场教学点，讲解建议提前一天预约。',
      '独自': '可以跟随景区讲解场次走，节奏自由；想省钱就住马鞍镇的民宿。'
    }[s.who] || '以景区当日公告为准。';

    return { picks: picks, day2: day2, why: why, note: note, budget: budget, start: s.dur === '半日' ? 9 * 60 : 8 * 60 + 30 };
  }

  var lastPlan = null;
  function renderPlan() {
    var s = PLAN;
    var r = buildPlan(s);
    lastPlan = r;
    if (!r.picks.length) return;
    var title = s.dur + ' · ' + (s.interest.join(' + ') || '红色历史') + ' 路线';
    var set = function (id, v) { var el = $('#' + id); if (el) el.innerHTML = v; };
    set('plTitle', esc(title));
    set('plMeta', esc('约 ' + (r.budget / 60) + ' 小时 · 步行强度 ' + (s.dur === '半日' ? '轻' : '中') + ' · 适合 ' + s.who));
    set('plCount', esc(pad(r.picks.length)));

    var html = '', t = r.start, day = 1;
    r.picks.forEach(function (p) {
      html += '<li><span class="t">' + clock(t) + '</span><div><b>' + esc(p.n) + '</b><span>' + esc(p.d) + '</span></div></li>';
      t += p.m + 10;
    });
    if (r.day2) {
      t = 8 * 60 + 30;
      r.day2.forEach(function (p) {
        html += '<li><span class="t">次日 ' + clock(t) + '</span><div><b>' + esc(p.n) + '</b><span>' + esc(p.d) + '</span></div></li>';
        t += p.m + 40;
      });
    }
    set('plSteps', html);
    set('plWhy', '<b>为什么这样排：</b>' + esc(r.why.join(' ')));
    set('plNote', '现场提示：' + esc(r.note) + ' 纪念馆 9:00—17:00 开放，周一闭馆检修，以景区公告为准。');
    var box = $('#plResult'); if (box) box.classList.add('on');
    var hint = $('#plHint');
    if (hint) hint.textContent = '已选：' + s.dur + ' · ' + (s.interest.join('、') || '未选兴趣') + ' · ' + s.who;
  }

  $$('[data-pl]').forEach(function (wrap) {
    var key = wrap.getAttribute('data-pl');
    $$('.pl-chip', wrap).forEach(function (btn) {
      on(btn, 'click', function () {
        var multi = key === 'interest';
        var now = btn.getAttribute('aria-pressed') === 'true';
        if (!multi) {
          $$('.pl-chip', wrap).forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
          btn.setAttribute('aria-pressed', 'true');
        } else {
          btn.setAttribute('aria-pressed', now ? 'false' : 'true');
        }
        if (multi && !$$('.pl-chip[aria-pressed="true"]', wrap).length) btn.setAttribute('aria-pressed', 'true');
        PLAN = readState();
        var hint = $('#plHint');
        if (hint) hint.textContent = '已选：' + PLAN.dur + ' · ' + (PLAN.interest.join('、') || '未选兴趣') + ' · ' + PLAN.who;
        Store.set('nc-plan', PLAN);
      });
    });
  });

  on($('#plGo'), 'click', function () { PLAN = readState(); Store.set('nc-plan', PLAN); renderPlan(); var box = $('#plResult'); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); });
  on($('#plReset'), 'click', function () {
    PLAN = { dur: '一日', interest: ['红色历史'], who: '独自' };
    $$('[data-pl]').forEach(function (wrap) {
      var key = wrap.getAttribute('data-pl');
      $$('.pl-chip', wrap).forEach(function (b) {
        var v = b.getAttribute('data-v');
        var on_ = key === 'interest' ? PLAN.interest.indexOf(v) > -1 : PLAN[key] === v;
        b.setAttribute('aria-pressed', on_ ? 'true' : 'false');
      });
    });
    var hint = $('#plHint'); if (hint) hint.textContent = '已选：一日 · 红色历史 · 独自';
    var box = $('#plResult'); if (box) box.classList.remove('on');
  });
  on($('#plSpeak'), 'click', function () {
    var txt = ($('#plTitle') || {}).textContent;
    if (!lastPlan || !txt) return;
    var body = lastPlan.picks.map(function (p) { return p.n + '。' + p.d; }).join(' ');
    if (!Speech.speak(txt + '。' + body)) alert('当前浏览器不支持语音合成，可以改用“复制文字版”。');
  });
  on($('#plCopy'), 'click', function () {
    if (!lastPlan) return;
    var lines = [($('#plTitle') || {}).textContent, ''];
    lastPlan.picks.forEach(function (p) { lines.push('· ' + p.n + '（约 ' + p.m + ' 分钟）：' + p.d); });
    if (lastPlan.day2) lastPlan.day2.forEach(function (p) { lines.push('· 次日 ' + p.n + '：' + p.d); });
    lines.push('', '提示：' + lastPlan.note);
    copyText(lines.join('\n'), this);
  });
  on($('#plJump'), 'click', function () {
    var target = $('#culture');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  function copyText(text, btn) {
    var done = function () { if (btn) { var o = btn.textContent; btn.textContent = '已复制'; setTimeout(function () { btn.textContent = o; }, 1600); } };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = doc.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      doc.body.appendChild(ta);
      ta.select();
      try { doc.execCommand('copy'); done(); } catch (e) { alert('复制失败，请手动选择文字。'); }
      doc.body.removeChild(ta);
    }
  }

  /* ------------------------------------------------------------- 阅读偏好 */
  (function () {
    var root = doc.documentElement;
    var pref = Store.get('nc-prefs', { warm: false, calm: false });
    var pop = $('#uiPop'), trig = $('.ui-trigger');
    function apply() {
      if (pref.warm) root.setAttribute('data-nc-warm', 'on'); else root.removeAttribute('data-nc-warm');
      if (pref.calm) root.setAttribute('data-nc-calm', 'on'); else root.removeAttribute('data-nc-calm');
      $$('[data-pref]', pop).forEach(function (b) {
        var key = b.getAttribute('data-pref');
        if (key === 'read') return;
        var state = !!pref[key];
        b.setAttribute('aria-pressed', state ? 'true' : 'false');
        var s = $('span.s', b);
        if (s) s.textContent = state ? 'ON' : 'OFF';
      });
    }
    apply();
    on(trig, 'click', function () { pop.hidden = !pop.hidden; trig.setAttribute('aria-expanded', pop.hidden ? 'false' : 'true'); });
    $$('[data-pref]', pop).forEach(function (b) {
      on(b, 'click', function () {
        var key = b.getAttribute('data-pref');
        if (key === 'read') { readCurrent(); return; }
        pref[key] = !pref[key];
        Store.set('nc-prefs', pref);
        apply();
      });
    });
    doc.addEventListener('click', function (e) {
      if (!pop.hidden && !pop.contains(e.target) && e.target !== trig && !trig.contains(e.target)) {
        pop.hidden = true;
        trig.setAttribute('aria-expanded', 'false');
      }
    });
  })();

  function readCurrent() {
    var sec = curSec && curSec.el ? curSec.el : doc.body;
    var head = $('.sec-title', sec) || $('h1, h2', sec);
    var desc = $('.sec-desc', sec);
    var paras = $$('p', sec).slice(0, 4).map(function (p) { return p.textContent.trim(); }).filter(Boolean);
    var text = (head ? head.textContent.replace(/\s+/g, '') + '。' : '') +
      (desc ? desc.textContent.trim() : '') + ' ' + paras.join(' ');
    if (!Speech.speak(text)) alert('当前浏览器不支持语音合成（Web Speech API），可以改用系统的“朗读屏幕”功能。');
  }

  /* --------------------------------------------------------- 命令面板 ⌘K */
  var cmdk = $('#cmdk'), cmdkInput = $('#cmdkInput'), cmdkList = $('#cmdkList');

  function palItems() {
    var items = [];
    SEC.forEach(function (s, i) {
      items.push({ label: s.label, hint: '章节', run: function () { goTo(s); } });
    });
    items.push({ label: '打开导览助手', hint: 'AI', run: openPanel });
    items.push({ label: '朗读当前章节', hint: '语音', run: readCurrent });
    items.push({ label: '云端献花', hint: '纪念', run: function () {
      var b = $('#zfBtn');
      if (b) { b.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (!b.disabled) b.click(); }
    } });
    items.push({ label: '生成一条行程', hint: '工具', run: function () {
      var p = $('#planner'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } });
    return items;
  }
  var ALL = [];
  function openCmdk() {
    if (!cmdk) return;
    ALL = palItems();
    cmdk.hidden = false;
    cmdkInput.value = '';
    renderCmdk('');
    setTimeout(function () { cmdkInput.focus(); }, 30);
  }
  function closeCmdk() { if (cmdk) cmdk.hidden = true; }
  function renderCmdk(q) {
    var n = normalize(q);
    var list = ALL.filter(function (it) { return !n || normalize(it.label).indexOf(n) > -1; });
    cmdkList.innerHTML = '';
    if (!list.length) {
      var li = doc.createElement('li');
      li.className = 'empty';
      li.textContent = '没有匹配的章节或操作';
      cmdkList.appendChild(li);
      return;
    }
    list.forEach(function (it, i) {
      var li = doc.createElement('li');
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
      li.innerHTML = '<span>' + esc(it.label) + '</span><span class="k">' + esc(it.hint) + '</span>';
      li.style.justifyContent = 'space-between';
      on(li, 'click', function () { closeCmdk(); it.run(); });
      cmdkList.appendChild(li);
    });
    cmdkList.dataset.count = list.length;
  }
  function moveSel(dir) {
    var items = $$('li[role="option"]', cmdkList);
    if (!items.length) return;
    var idx = items.findIndex(function (li) { return li.getAttribute('aria-selected') === 'true'; });
    idx = (idx + dir + items.length) % items.length;
    items.forEach(function (li, i) { li.setAttribute('aria-selected', i === idx ? 'true' : 'false'); });
    items[idx].scrollIntoView({ block: 'nearest' });
  }
  on(cmdkInput, 'input', function () { renderCmdk(cmdkInput.value); });
  on(cmdk, 'click', function (e) { if (e.target === cmdk) closeCmdk(); });

  doc.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 'k') { e.preventDefault(); cmdk.hidden ? openCmdk() : closeCmdk(); return; }
    if (e.key === 'Escape') {
      if (!cmdk.hidden) { closeCmdk(); return; }
      if (!aiPanel.hidden) { closePanel(); return; }
      var pop = $('#uiPop'); if (pop && !pop.hidden) pop.hidden = true;
    }
    if (!cmdk.hidden) {
      if (e.key === 'ArrowDown') { e.preventDefault(); moveSel(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); moveSel(-1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        var sel = $('li[aria-selected="true"]', cmdkList);
        if (sel) sel.click();
      }
    }
  });

  /* ------------------------------------------------------------- 章节指示轨 */
  (function () {
    var rail = $('#ncRail');
    if (!rail) return;
    SEC.forEach(function (s) {
      if (!s.el.id) s.el.id = 'nc-sec-' + Math.random().toString(36).slice(2, 7);
      var b = doc.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', '跳到：' + s.label);
      b.setAttribute('aria-current', 'false');
      b.innerHTML = '<i></i><span>' + esc(s.label) + '</span>';
      on(b, 'click', function () { goTo(s); });
      rail.appendChild(b);
      s.btn = b;
    });
  })();

  /* ------------------------------------------- 阅读位置感知（含未读推荐） */
  var seen = Store.get('nc-seen', {});
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting && en.intersectionRatio > 0.25) {
          var s = SEC.filter(function (x) { return x.el === en.target; })[0];
          if (!s) return;
          curSec = s;
          SEC.forEach(function (x) { if (x.btn) x.btn.setAttribute('aria-current', x === s ? 'true' : 'false'); });
          if (!seen[s.label]) { seen[s.label] = Date.now(); Store.set('nc-seen', seen); }
        }
      });
    }, { threshold: [0.26, 0.5] });
    SEC.forEach(function (s) { io.observe(s.el); });
  }

  /* -------------------------------------------------------------- 对外接口 */
  window.NC_AI = {
    version: '1.0.0',
    engine: 'local-rules',
    ask: ask,
    sections: function () { return SEC.map(function (s) { return s.label; }); },
    plan: function (state) { return buildPlan(state || readState()); },
    speak: function (t) { return Speech.speak(t); },
    /* 接入真实模型时的唯一改动点：
       ask 目前是同步返回 {text, chips, src}。若要接后端，把 ask 换成 async 函数，
       并在 submit() 里 await，同时把“来源”改为模型返回的出处；
       切勿把用户数据（本机留言、偏好）直接发送出去。 */
    __internal: { buildPlan: buildPlan, readState: readState, KB: KB }
  };

  /* 恢复上次选择的行程条件 */
  (function () {
    var saved = Store.get('nc-plan', null);
    if (!saved) return;
    PLAN = saved;
    $$('[data-pl]').forEach(function (wrap) {
      var key = wrap.getAttribute('data-pl');
      $$('.pl-chip', wrap).forEach(function (b) {
        var v = b.getAttribute('data-v');
        var on_ = key === 'interest' ? (saved.interest || []).indexOf(v) > -1 : saved[key] === v;
        b.setAttribute('aria-pressed', on_ ? 'true' : 'false');
      });
    });
    var hint = $('#plHint');
    if (hint) hint.textContent = '已选：' + PLAN.dur + ' · ' + ((PLAN.interest || []).join('、') || '未选兴趣') + ' · ' + PLAN.who;
  })();
})();