/**
 * MalekCode - Optimized Frontend Controller
 */
'use strict';

const $ = (s, p = document) => p.querySelector(s);
const $$ = (s, p = document) => p.querySelectorAll(s);
const val = (s) => $(s)?.value || 0;

const state = {
    img: null,
    currImg: null,
    api: 'http://localhost:5000/process-image',
    crop: { active: false, x: 0, y: 0, w: 0, h: 0, dragging: false }
};

const dom = {};

// --- Utilities ---
const toast = (msg, type = 'success') => {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<span>${type==='success'?'✓':'✗'}</span><span>${msg}</span>`;
    $('#toastContainer').appendChild(t);
    setTimeout(() => t.remove(), 3000);
};

const utils = {
    toBlob: (cvs) => new Promise(r => cvs.toBlob(r, 'image/png')),
    load: (src) => new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src.startsWith('data:') ? src : `data:image/png;base64,${src}`;
    }),
    loading: (btn, on) => {
        if(!btn) return;
        btn.disabled = on;
        if(on) { btn.dataset.text = btn.textContent; btn.textContent = '...'; } 
        else { btn.textContent = btn.dataset.text || btn.textContent; }
    }
};

// --- Core ---
const core = {
    async request(type, params = {}, blob = null) {
        const fd = new FormData();
        if(blob) fd.append('image', blob);
        fd.append('type', type);
        Object.entries(params).forEach(([k,v]) => v != null && fd.append(k,v));
        
        const r = await fetch(state.api, { method: 'POST', body: fd });
        if(!r.ok) throw new Error((await r.json().catch(()=>({}))).error || 'Error');
        return r.json();
    },

    async process(type, params = {}, btn = null) {
        if (!state.currImg && type !== 'upload') return toast('Upload image first', 'error');
        utils.loading(btn, true);
        try {
            const tab = $('.nav-tab.active')?.dataset.tab || 'basic';
            const cvs = tab === 'histogram' ? dom.histCanvas : (tab === 'filters' ? dom.filterCanvas : dom.canvas);
            
            // For simple data requests (histogram data), don't send huge blobs if not needed, 
            // but currently backend usually needs image.
            const blob = await utils.toBlob(cvs); 
            const res = await this.request(type, params, blob);
            
            if(res.image) await ui.update(tab, res.image);
            if(res.histogram) ui.drawHist(res.histogram);
            
            if (type !== 'histogram_data') toast('Done!');
        } catch(e) { 
            console.error(e); 
            toast(e.message, 'error'); 
        } finally { 
            utils.loading(btn, false); 
        }
    }
};

// --- UI & Canvas ---
const ui = {
    async update(tab, src) {
        const img = await utils.load(src);
        state.currImg = src;
        const [c, p] = tab === 'histogram' ? [dom.histCanvas, dom.histPlaceholder] : 
                       tab === 'filters' ? [dom.filterCanvas, dom.filterPlaceholder] : 
                       [dom.canvas, dom.placeholder];
        
        c.width = img.width; c.height = img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        c.style.display = 'block'; p.style.display = 'none';
        
        if($('#imageShape')) $('#imageShape').textContent = `${img.width} × ${img.height}`;
    },

    drawHist(data) {
        const draw = (cvs, vals, color) => {
            if(!cvs || !vals) return;
            const ctx = cvs.getContext('2d');
            const w = cvs.width = cvs.offsetWidth, h = cvs.height = cvs.offsetHeight;
            const max = Math.max(...vals) || 1;
            ctx.clearRect(0,0,w,h);
            
            const grad = ctx.createLinearGradient(0, h, 0, 0);
            grad.addColorStop(0, 'transparent'); 
            grad.addColorStop(1, color);
            ctx.fillStyle = grad;
            
            ctx.beginPath(); ctx.moveTo(0, h);
            vals.forEach((v, i) => ctx.lineTo(i * w / 256, h - (v / max) * h));
            ctx.lineTo(w, h); ctx.fill();
        };
        draw(dom.histRed, data.red, 'rgb(255,100,100)');
        draw(dom.histGreen, data.green, 'rgb(100,255,100)');
        draw(dom.histBlue, data.blue, 'rgb(100,150,255)');
        draw($('#histogramGray'), data.gray, '#aaa');
    }
};

// --- Features ---
const crop = {
    toggle() {
        state.crop.active = !state.crop.active;
        if(dom.cropBtn) {
            dom.cropBtn.textContent = state.crop.active ? 'Disable Crop' : 'Enable Crop Mode';
            dom.cropBtn.classList.toggle('active', state.crop.active);
        }
        dom.canvas.style.cursor = state.crop.active ? 'crosshair' : 'default';
        $('#cropBox').style.display = 'none';
        $('#applyCropBtn').disabled = true;
    },
    updateBox() {
        if(!state.crop.w) return;
        const r = dom.canvas.getBoundingClientRect();
        const scX = r.width / dom.canvas.width;
        const scY = r.height / dom.canvas.height;
        const box = $('#cropBox');
        
        // Calculate visual position relative to the wrapper
        // NOTE: simplistic approach, assumes wrapper is relative
        const x = Math.min(state.crop.x, state.crop.x + state.crop.w);
        const y = Math.min(state.crop.y, state.crop.y + state.crop.h);
        const w = Math.abs(state.crop.w);
        const h = Math.abs(state.crop.h);

        box.style.display = 'block';
        box.style.left = `${x * scX + dom.canvas.offsetLeft}px`;
        box.style.top = `${y * scY + dom.canvas.offsetTop}px`;
        box.style.width = `${w * scX}px`;
        box.style.height = `${h * scY}px`;
    }
};

// --- Initialization ---
const init = () => {
    // Cache
    ['canvas','histCanvas','filterCanvas','placeholder','histPlaceholder','filterPlaceholder',
     'cropBtn','histRed','histGreen','histBlue'].forEach(id => dom[id] = $(`#${id === 'canvas' ? 'imageCanvas' : id === 'histCanvas' ? 'histogramImageCanvas' : id === 'filterCanvas' ? 'filterImageCanvas' : id === 'cropBtn' ? 'cropModeBtn' : id}`));

    dom.canvas = $('#imageCanvas'); // Ensure exact mapping if generic fell short
    
    // 1. Navigation
    $$('.nav-tab').forEach(t => t.onclick = () => {
        $$('.nav-tab').forEach(x => x.classList.remove('active'));
        $$('.tab-content').forEach(x => x.classList.remove('active'));
        t.classList.add('active');
        $(`#tab-${t.dataset.tab}`).classList.add('active');
        if(state.currImg) ui.update(t.dataset.tab, state.currImg);
    });

    // 2. Upload
    const onUpload = (f) => {
        if(!f?.type.startsWith('image')) return toast('Invalid image', 'error');
        const r = new FileReader();
        r.onload = (e) => {
            state.img = e.target.result;
            ui.update('basic', state.img);
            toast('Loaded');
        };
        r.readAsDataURL(f);
    };
    $('#uploadArea').onclick = () => $('#imageInput').click();
    $('#imageInput').onchange = (e) => onUpload(e.target.files[0]);
    
    const dz = $('#uploadArea');
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag-over'); };
    dz.ondragleave = () => dz.classList.remove('drag-over');
    dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('drag-over'); onUpload(e.dataTransfer.files[0]); };

    // 3. Operations Config
    const binds = [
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

    binds.forEach(b => {
        const el = $(b.id);
        if(el) el.onclick = () => core.process(b.op, b.data ? b.data() : {}, el);
    });

    // 4. Groups (Filters, Edge, Morph)
    ['filter', 'edge', 'morph'].forEach(grp => {
        $$(`.filter-btn[data-${grp}]`).forEach(btn => btn.onclick = () => {
            $$(`.filter-btn`).forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            let type = btn.dataset[grp];
            if(type === 'average') type = 'mean';
            core.process(type, {}, btn);
        });
    });

    // 5. Sliders (Brightness/Contrast)
    ['brightness', 'contrast'].forEach(k => {
        const sl = $(`#${k}Slider`);
        if(sl) {
            sl.oninput = (e) => $(`#${k}Value`).textContent = e.target.value;
            sl.onchange = () => core.process('brightness_contrast', { 
                brightness: val('#brightnessSlider'), contrast: val('#contrastSlider') 
            });
        }
    });

    // 6. Crop Logic
    if(dom.cropBtn) dom.cropBtn.onclick = crop.toggle;
    const cvs = dom.canvas;
    
    cvs.onmousedown = (e) => {
        if(!state.crop.active) return;
        const rect = cvs.getBoundingClientRect();
        state.crop.dragging = true;
        state.crop.x = (e.clientX - rect.left) * (cvs.width / rect.width);
        state.crop.y = (e.clientY - rect.top) * (cvs.height / rect.height);
        state.crop.w = 0; state.crop.h = 0;
    };
    
    window.onmousemove = (e) => { // window to handle drag out
        if(!state.crop.dragging) return;
        const rect = cvs.getBoundingClientRect();
        const curX = (e.clientX - rect.left) * (cvs.width / rect.width);
        const curY = (e.clientY - rect.top) * (cvs.height / rect.height);
        state.crop.w = curX - state.crop.x;
        state.crop.h = curY - state.crop.y;
        crop.updateBox();
    };
    
    window.onmouseup = () => {
        if(state.crop.dragging) {
            state.crop.dragging = false;
            if(Math.abs(state.crop.w) > 5) $('#applyCropBtn').disabled = false;
        }
    };
    
    $('#applyCropBtn').onclick = () => {
        const {x, y, w, h} = state.crop;
        // Normalize negatives
        const nx = w < 0 ? x + w : x;
        const ny = h < 0 ? y + h : y;
        core.process('crop', { 
            crop_x: Math.abs(nx), crop_y: Math.abs(ny), 
            crop_width: Math.abs(w), crop_height: Math.abs(h) 
        }, $('#applyCropBtn')).then(() => {
             crop.toggle(); // Turn off after crop
             // Show modal result
             if(state.currImg) {
                 $('#croppedImage').src = state.currImg;
                 $('#cropModal').classList.add('active');
             }
        });
    };
    
    // Modal
    $('#cancelCropBtn').onclick = () => $('#cropModal').classList.remove('active');
    $('#saveCropBtn').onclick = () => {
        const a = document.createElement('a');
        a.href = $('#croppedImage').src;
        a.download = 'edited.png';
        a.click();
        $('#cropModal').classList.remove('active');
    };

    console.log('⚡ MalekCode Optimized');
};

document.addEventListener('DOMContentLoaded', init);