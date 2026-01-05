/**
 * MalekCode - Optimized Frontend Controller
 */
'use strict'; // ← يستخدم الوضع الصارم للتحقق من الأخطاء البرمجية

// تعريف دوال اختصار لاختيار العناصر من الـDOM
const $ = (s, p = document) => p.querySelector(s); // ← اختصار لـ querySelector
const $$ = (s, p = document) => p.querySelectorAll(s); // ← اختصار لـ querySelectorAll
const val = (s) => $(s)?.value || 0; // ← للحصول على قيمة عنصر، أو 0 إذا كان غير موجود

// كائن الحالة الرئيسي الذي يخزن جميع البيانات الديناميكية للتطبيق
const state = {
    img: null, // ← الصورة الأصلية
    currImg: null, // ← الصورة الحالية المعالجة
    api: 'http://localhost:5000/process-image', // ← رابط API الخادم الخلفي
    crop: { // ← حالة نظام القص (Crop)
        active: false, // ← هل وضع القص مفعل؟
        x: 0, // ← الإحداثي الأفقى لنقطة البداية
        y: 0, // ← الإحداثي الرأسي لنقطة البداية
        w: 0, // ← عرض منطقة القص
        h: 0, // ← ارتفاع منطقة القص
        dragging: false // ← هل يتم سحب الماوس حاليًا؟
    }
};

const dom = {}; // ← كائن لتخزين مراجع عناصر الـDOM للوصول السريع

// وظيفة لعرض إشعارات مؤقتة (Toast Notifications)
const toast = (msg, type = 'success') => {
    const t = document.createElement('div'); // ← إنشاء عنصر div جديد
    t.className = `toast ${type}`; // ← إضافة class بناءً على النوع
    t.innerHTML = `<span>${type==='success'?'✓':'✗'}</span><span>${msg}</span>`; // ← إضافة المحتوى
    $('#toastContainer').appendChild(t); // ← إضافة العنصر للحاوية
    setTimeout(() => t.remove(), 3000); // ← حذف العنصر بعد 3 ثوانٍ تلقائيًا
};

// كائن للأدوات المساعدة
const utils = {
    // تحويل Canvas إلى Blob (كائن بيانات ثنائي)
    toBlob: (cvs) => new Promise(r => cvs.toBlob(r, 'image/png')),
    
    // تحميل صورة من مصدر (مسار أو بيانات base64)
    load: (src) => new Promise((resolve, reject) => {
        const img = new Image(); // ← إنشاء عنصر صورة جديد
        img.onload = () => resolve(img); // ← عند نجاح التحميل
        img.onerror = reject; // ← عند فشل التحميل
        // إذا كان المصدر ليس base64، تحويله إلى base64
        img.src = src.startsWith('data:') ? src : `data:image/png;base64,${src}`;
    }),
    
    // عرض حالة التحميل على الأزرار
    loading: (btn, on) => {
        if(!btn) return; // ← إذا لم يكن الزر موجودًا، توقف
        btn.disabled = on; // ← تعطيل/تفعيل الزر
        if(on) { 
            btn.dataset.text = btn.textContent; // ← حفظ النص الأصلي
            btn.textContent = '...'; // ← عرض نقاط للإشارة للتحميل
        } else { 
            btn.textContent = btn.dataset.text || btn.textContent; // ← استعادة النص الأصلي
        }
    }
};

const core = {
    // إرسال طلب إلى الخادم الخلفي (API)
    async request(type, params = {}, blob = null) {
        const fd = new FormData(); // ← إنشاء FormData لإرسال البيانات
        
        // إضافة البيانات إلى FormData
        if(blob) fd.append('image', blob); // ← إذا كان هناك صورة
        fd.append('type', type); // ← نوع العملية المطلوبة
        
        // إضافة جميع المعاملات (parameters)
        Object.entries(params).forEach(([k,v]) => v != null && fd.append(k,v));
        
        // إرسال الطلب باستخدام fetch
        const r = await fetch(state.api, { method: 'POST', body: fd });
        
        // التحقق من نجاح الطلب
        if(!r.ok) throw new Error((await r.json().catch(()=>({}))).error || 'Error');
        
        return r.json(); // ← إرجاع الاستجابة كـ JSON
    },

    // معالجة الصورة بناءً على نوع العملية
    async process(type, params = {}, btn = null) {
        // التحقق من وجود صورة (ماعدا عملية الرفع upload)
        if (!state.currImg && type !== 'upload') return toast('Upload image first', 'error');
        
        utils.loading(btn, true); // ← عرض حالة التحميل على الزر
        
        try {
            // تحديد أي Canvas سيتم استخدامه بناءً على التبويب النشط
            const tab = $('.nav-tab.active')?.dataset.tab || 'basic';
            const cvs = tab === 'histogram' ? dom.histCanvas : 
                       (tab === 'filters' ? dom.filterCanvas : dom.canvas);
            
            // تحويل Canvas الحالي إلى Blob
            const blob = await utils.toBlob(cvs); 
            
            // إرسال الطلب إلى الخادم
            const res = await this.request(type, params, blob);
            
            // تحديث الواجهة بناءً على الاستجابة
            if(res.image) await ui.update(tab, res.image);
            if(res.histogram) ui.drawHist(res.histogram);
            
            // عرض إشعار نجاح (ماعدا طلبات بيانات الهيستوجرام)
            if (type !== 'histogram_data') toast('Done!');
            
        } catch(e) { 
            console.error(e); // ← طباعة الخطأ في الكونسول
            toast(e.message, 'error'); // ← عرض إشعار خطأ
        } finally { 
            utils.loading(btn, false); // ← إخفاء حالة التحميل
        }
    }
};


const ui = {
    // تحديث الصورة المعروضة على Canvas
    async update(tab, src) {
        // تحميل الصورة من المصدر
        const img = await utils.load(src);
        state.currImg = src; // ← تحديث الصورة الحالية في الحالة
        
        // تحديد أي Canvas و Placeholder سيتم تحديثهما
        const [c, p] = tab === 'histogram' ? [dom.histCanvas, dom.histPlaceholder] : 
                       tab === 'filters' ? [dom.filterCanvas, dom.filterPlaceholder] : 
                       [dom.canvas, dom.placeholder];
        
        // تعيين أبعاد Canvas لتناسب أبعاد الصورة
        c.width = img.width; 
        c.height = img.height;
        
        // رسم الصورة على Canvas
        c.getContext('2d').drawImage(img, 0, 0);
        
        // إظهار Canvas وإخفاء Placeholder
        c.style.display = 'block'; 
        p.style.display = 'none';
        
        // تحديث معلومات أبعاد الصورة إذا كان العنصر موجودًا
        if($('#imageShape')) $('#imageShape').textContent = `${img.width} × ${img.height}`;
    },

    // رسم الهيستوجرام (مخطط توزيع الألوان)
    drawHist(data) {
        // دالة داخلية لرسم مخطط واحد
        const draw = (cvs, vals, color) => {
            if(!cvs || !vals) return; // ← إذا لم يكن Canvas أو بيانات موجودة
            
            const ctx = cvs.getContext('2d');
            // تعيين أبعاد Canvas لتناسب الحاوية
            const w = cvs.width = cvs.offsetWidth;
            const h = cvs.height = cvs.offsetHeight;
            const max = Math.max(...vals) || 1; // ← أقصى قيمة للقياس
            
            // مسح Canvas السابق
            ctx.clearRect(0,0,w,h);
            
            // إنشاء تدرج لوني من الأسفل للأعلى
            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, 'transparent'); // ← شفاف في الأسفل
            grad.addColorStop(1, color); // ← اللون الكامل في الأعلى
            ctx.fillStyle = grad;
            
            // رسم المخطط (رسم بياني خطي)
            ctx.beginPath(); 
            ctx.moveTo(0, h); // ← البدء من الزاوية اليسرى السفلية
            
            // رسم خط لكل قيمة
            vals.forEach((v, i) => ctx.lineTo(i * w / 256, h - (v / max) * h));
            
            ctx.lineTo(w, h); // ← الرجوع للزاوية اليمنى السفلية
            ctx.fill(); // ← تعبئة المساحة
        };
        
        // رسم هيستوجرام لكل قناة لونية
        draw(dom.histRed, data.red, 'rgb(255,100,100)'); // ← الأحمر
        draw(dom.histGreen, data.green, 'rgb(100,255,100)'); // ← الأخضر
        draw(dom.histBlue, data.blue, 'rgb(100,150,255)'); // ← الأزرق
        draw($('#histogramGray'), data.gray, '#aaa'); // ← التدرج الرمادي
    }
};

const crop = {
    // تبديل وضع القص (تشغيل/إيقاف)
    toggle() {
        state.crop.active = !state.crop.active; // ← تبديل الحالة
        
        // تحديث نص الزر
        if(dom.cropBtn) {
            dom.cropBtn.textContent = state.crop.active ? 'Disable Crop' : 'Enable Crop Mode';
            dom.cropBtn.classList.toggle('active', state.crop.active);
        }
        
        // تغيير شكل المؤشر على Canvas
        dom.canvas.style.cursor = state.crop.active ? 'crosshair' : 'default';
        
        // إخفاء مربع القص وتعطيل زر التطبيق
        $('#cropBox').style.display = 'none';
        $('#applyCropBtn').disabled = true;
    },
    
    // تحديث مربع القص المعروض على الشاشة
    updateBox() {
        if(!state.crop.w) return; // ← إذا لم يكن هناك عرض، توقف
        
        // حساب عوامل التحجيم (Scaling) بين أبعاد Canvas الفعلية والعرض على الشاشة
        const r = dom.canvas.getBoundingClientRect();
        const scX = r.width / dom.canvas.width; // ← عامل التحجيم الأفقي
        const scY = r.height / dom.canvas.height; // ← عامل التحجيم الرأسي
        
        const box = $('#cropBox');
        
        // حساب الحد الأدنى والحد الأقصى للإحداثيات (للتعامل مع السحب العكسي)
        const x = Math.min(state.crop.x, state.crop.x + state.crop.w);
        const y = Math.min(state.crop.y, state.crop.y + state.crop.h);
        const w = Math.abs(state.crop.w);
        const h = Math.abs(state.crop.h);

        // تحديث موقع وأبعاد مربع القص على الشاشة
        box.style.display = 'block';
        box.style.left = `${x * scX + dom.canvas.offsetLeft}px`; // ← الموقع الأفقي
        box.style.top = `${y * scY + dom.canvas.offsetTop}px`; // ← الموقع الرأسي
        box.style.width = `${w * scX}px`; // ← العرض
        box.style.height = `${h * scY}px`; // ← الارتفاع
    }
};


const init = () => {
    // **تخزين عناصر DOM في الكائن dom للوصول السريع**
    ['canvas','histCanvas','filterCanvas','placeholder','histPlaceholder','filterPlaceholder',
     'cropBtn','histRed','histGreen','histBlue'].forEach(id => 
        dom[id] = $(`#${id === 'canvas' ? 'imageCanvas' : 
                    id === 'histCanvas' ? 'histogramImageCanvas' : 
                    id === 'filterCanvas' ? 'filterImageCanvas' : 
                    id === 'cropBtn' ? 'cropModeBtn' : id}`)
    );

    // التأكد من وجود مرجع لـ Canvas الرئيسي
    dom.canvas = $('#imageCanvas');
    
    // **1. التنقل بين التبويبات (Tabs)**
    $$('.nav-tab').forEach(t => t.onclick = () => {
        // إزالة التحديد من جميع التبويبات
        $$('.nav-tab').forEach(x => x.classList.remove('active'));
        $$('.tab-content').forEach(x => x.classList.remove('active'));
        
        // إضافة التحديد للتبويب الحالي
        t.classList.add('active');
        $(`#tab-${t.dataset.tab}`).classList.add('active');
        
        // إذا كانت هناك صورة، تحديث عرضها في التبويب الجديد
        if(state.currImg) ui.update(t.dataset.tab, state.currImg);
    });

    // **2. رفع الصور (Upload)**
    const onUpload = (f) => {
        // التحقق من نوع الملف
        if(!f?.type.startsWith('image')) return toast('Invalid image', 'error');
        
        const r = new FileReader(); // ← كائن لقراءة الملفات
        r.onload = (e) => {
            state.img = e.target.result; // ← حفظ الصورة
            ui.update('basic', state.img); // ← عرض الصورة
            toast('Loaded'); // ← إشعار النجاح
        };
        r.readAsDataURL(f); // ← قراءة الملف كـ Data URL
    };
    
    // التعامل مع النقر على منطقة الرفع
    $('#uploadArea').onclick = () => $('#imageInput').click();
    
    // التعامل مع اختيار ملف من input
    $('#imageInput').onchange = (e) => onUpload(e.target.files[0]);
    
    // **التعامل مع السحب والإفلات (Drag and Drop)**
    const dz = $('#uploadArea');
    dz.ondragover = (e) => { 
        e.preventDefault(); 
        dz.classList.add('drag-over'); // ← إضافة تأثير السحب
    };
    dz.ondragleave = () => dz.classList.remove('drag-over'); // ← إزالة التأثير
    dz.ondrop = (e) => { 
        e.preventDefault(); 
        dz.classList.remove('drag-over'); 
        onUpload(e.dataTransfer.files[0]); // ← معالجة الملف المسحوب
    };

    // **3. إعدادات العمليات الأساسية**
    const binds = [
        // (العنصر، العملية، دالة لإرجاع المعاملات)
        { id: '#scaleBtn', op: 'scale', data: () => ({ scale_factor: val('#scaleFactor') }) },
        { id: '#rotateBtn', op: 'rotate', data: () => ({ angle: val('#rotateAngle') }) },
        { id: '#translateBtn', op: 'translate', data: () => ({ tx: val('#translateX'), ty: val('#translateY') }) },
        { id: '#equalizeBtn', op: 'histogram' },
        { id: '#negativeBtn', op: 'negative' },
        { id: '#logBtn', op: 'log' },
        { id: '#showHistogramBtn', op: 'histogram_data' },
        { id: '#sharpenBtn', op: 'sharpen' },
        { id: '.flip-btn[data-flip="horizontal"]', op: 'flip_horizontal' },
        { id: '.flip-btn[data-flip="vertical"]', op: 'flip_vertical' }
    ];

    // ربط كل زر بدالته المناسبة
    binds.forEach(b => {
        const el = $(b.id);
        if(el) el.onclick = () => core.process(b.op, b.data ? b.data() : {}, el);
    });

    // **4. المجموعات (المرشحات، الحواف، التحويلات المورفولوجية)**
    ['filter', 'edge', 'morph'].forEach(grp => {
        $$(`.filter-btn[data-${grp}]`).forEach(btn => btn.onclick = () => {
            // إزالة التحديد من جميع الأزرار
            $$(`.filter-btn`).forEach(b => b.classList.remove('active'));
            
            // إضافة التحديد للزر الحالي
            btn.classList.add('active');
            
            // تحديد نوع العملية (مع تحويل بعض الأسماء)
            let type = btn.dataset[grp];
            if(type === 'average') type = 'mean';
            
            // تنفيذ العملية
            core.process(type, {}, btn);
        });
    });

    // **5. المنزلقات (Brightness/Contrast)**
    ['brightness', 'contrast'].forEach(k => {
        const sl = $(`#${k}Slider`);
        if(sl) {
            // تحديث القيمة المعروضة عند التغيير
            sl.oninput = (e) => $(`#${k}Value`).textContent = e.target.value;
            
            // عند الانتهاء من التغيير، إرسال الطلب
            sl.onchange = () => core.process('brightness_contrast', { 
                brightness: val('#brightnessSlider'), 
                contrast: val('#contrastSlider') 
            });
        }
    });

    // **6. منطق القص (Crop Logic)**
    if(dom.cropBtn) dom.cropBtn.onclick = crop.toggle;
    
    const cvs = dom.canvas;
    
    // **حدث ضغط الماوس على Canvas (بدء السحب)**
    cvs.onmousedown = (e) => {
        if(!state.crop.active) return; // ← إذا لم يكن وضع القص مفعل، توقف
        
        const rect = cvs.getBoundingClientRect();
        state.crop.dragging = true; // ← بدء حالة السحب
        
        // حساب إحداثيات البداية (محولة لأبعاد Canvas الفعلية)
        state.crop.x = (e.clientX - rect.left) * (cvs.width / rect.width);
        state.crop.y = (e.clientY - rect.top) * (cvs.height / rect.height);
        
        // إعادة تعيين الأبعاد
        state.crop.w = 0; 
        state.crop.h = 0;
    };
    
    // **حدث حركة الماوس (خلال السحب)**
    window.onmousemove = (e) => {
        if(!state.crop.dragging) return; // ← إذا لم يكن في حالة سحب، توقف
        
        const rect = cvs.getBoundingClientRect();
        
        // حساب الإحداثيات الحالية
        const curX = (e.clientX - rect.left) * (cvs.width / rect.width);
        const curY = (e.clientY - rect.top) * (cvs.height / rect.height);
        
        // حساب العرض والارتفاع بناءً على الفرق
        state.crop.w = curX - state.crop.x;
        state.crop.h = curY - state.crop.y;
        
        // تحديث مربع القص المعروض
        crop.updateBox();
    };
    
    // **حدث رفع الماوس (إنهاء السحب)**
    window.onmouseup = () => {
        if(state.crop.dragging) {
            state.crop.dragging = false; // ← إنهاء حالة السحب
            
            // إذا كان الحجم كافي، تفعيل زر التطبيق
            if(Math.abs(state.crop.w) > 5) $('#applyCropBtn').disabled = false;
        }
    };
    
    // **تطبيق القص الفعلي**
    $('#applyCropBtn').onclick = () => {
        const {x, y, w, h} = state.crop;
        
        // تطبيع الإحداثيات (للتعامل مع السحب العكسي)
        const nx = w < 0 ? x + w : x;
        const ny = h < 0 ? y + h : y;
        
        // إرسال طلب القص
        core.process('crop', { 
            crop_x: Math.abs(nx), 
            crop_y: Math.abs(ny), 
            crop_width: Math.abs(w), 
            crop_height: Math.abs(h) 
        }, $('#applyCropBtn')).then(() => {
            crop.toggle(); // ← إيقاف وضع القص بعد الانتهاء
            
            // عرض الصورة المقطوعة في نافذة منبثقة
            if(state.currImg) {
                $('#croppedImage').src = state.currImg;
                $('#cropModal').classList.add('active');
            }
        });
    };
    
    // **النافذة المنبثقة للقص**
    $('#cancelCropBtn').onclick = () => $('#cropModal').classList.remove('active');
    
    // **حفظ الصورة المقطوعة**
    $('#saveCropBtn').onclick = () => {
        const a = document.createElement('a'); // ← إنشاء رابط تحميل
        a.href = $('#croppedImage').src;
        a.download = 'edited.png'; // ← اسم الملف الافتراضي
        a.click(); // ← تنفيذ النقر على الرابط
        $('#cropModal').classList.remove('active'); // ← إغلاق النافذة
    };

    console.log('⚡ MalekCode Optimized'); // ← رسالة تأكيد التشغيل
};

// تشغيل التطبيق عند تحميل الصفحة
document.addEventListener('DOMContentLoaded', init);