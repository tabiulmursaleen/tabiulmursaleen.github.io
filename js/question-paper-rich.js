(() => {
  const ns = "http://www.w3.org/2000/svg";
  const symbols = ["×","÷","±","√","π","θ","α","β","Δ","°","≤","≥","≠","→","⇌","∞","²","³","₁","₂","₃","Ω","μ","λ"];
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = (text, action) => {
    const node = el("button", text, "secondary");
    node.type = "button"; node.addEventListener("click", action); return node;
  };
  const svgNode = (tag, attrs) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    return node;
  };
  function drawing(shapes) {
    const svg = svgNode("svg", { viewBox: "0 0 360 180", role: "img", "aria-label": "চিত্র" });
    shapes.forEach((s, index) => {
      const x = Number(s.x) || 0, y = Number(s.y) || 0, w = Number(s.w) || 0, h = Number(s.h) || 0;
      const base = { stroke: "#111", "stroke-width": 1.8, fill: "none" };
      let node;
      if (s.type === "rect") node = svgNode("rect", { ...base, x: Math.min(x,x+w), y: Math.min(y,y+h), width: Math.abs(w), height: Math.abs(h) });
      else if (s.type === "circle") node = svgNode("ellipse", { ...base, cx: x+w/2, cy: y+h/2, rx: Math.abs(w/2), ry: Math.abs(h/2) });
      else if (s.type === "text") {
        node = svgNode("text", { x, y, fill: "#111", "font-size": 15, "font-family": "Kalpurush, sans-serif" });
        node.textContent = String(s.text || "");
      } else if (s.type === "pen") {
        node = svgNode("polyline", { ...base, points: (s.points || []).map(p=>p.x+","+p.y).join(" ") });
      } else {
        node = svgNode("g", {});
        node.append(svgNode("line", { ...base, x1:x, y1:y, x2:x+w, y2:y+h }));
        if (s.type === "arrow") {
          const a = Math.atan2(h,w), ex=x+w, ey=y+h;
          node.append(svgNode("polyline", { ...base, points: `${ex-9*Math.cos(a-.45)},${ey-9*Math.sin(a-.45)} ${ex},${ey} ${ex-9*Math.cos(a+.45)},${ey-9*Math.sin(a+.45)}` }));
        }
      }
      node.dataset.shapeIndex = index; svg.append(node);
    });
    return svg;
  }
  function imageLayout(img,block) {
    const width=Math.max(10,Math.min(100,Number(block.width)||75));
    const align=["left","center","right"].includes(block.align)?block.align:"left";
    img.style.width=width+"%";
    img.style.marginLeft=align==="left"?"0":"auto";
    img.style.marginRight=align==="right"?"0":"auto";
  }
  function renderBlock(block, english=false, alignment="") {
    const box = el("div", "", "rich-content-block");
    if(alignment)box.style.textAlign=alignment;
    if (block.type === "mcq") {
      const list = el("div", "", "rich-mcq-options");
      (block.options || []).forEach((value, i) => list.append(el("span", (english?String.fromCharCode(97+i):"কখগঘঙচ"[i]) + ") " + value)));
      box.append(list);
    } else if (block.type === "table") {
      const table = el("table");
      (block.cells || []).forEach(row => {
        const tr = el("tr"); row.forEach(value => tr.append(el("td", String(value || "")))); table.append(tr);
      });
      const align=["left","center","right"].includes(block.align)?block.align:"left";
      table.style.width=((block.cells?.[0]?.length || 1)*22)+"mm";
      table.style.marginLeft=align==="left"?"0":"auto";
      table.style.marginRight=align==="right"?"0":"auto";
      table.querySelectorAll("td").forEach(td=>{if(block.cellAlign)td.style.textAlign=block.cellAlign;});
      box.append(table);
    } else if (block.type === "image" && /^data:image\/(png|jpeg|webp);base64,/.test(block.src || "")) {
      const img = el("img"); img.src = block.src; img.alt = block.caption || "চিত্র";
      img.className="rich-resizable-image";imageLayout(img,block);box.append(img);
      box.style.textAlign=block.align || "left";
      if (block.caption) box.append(el("div", block.caption, "rich-image-caption"));
    } else if (block.type === "drawing") box.append(drawing(block.shapes || []));
    else if (block.type === "equation" && Array.isArray(block.tree)) {
      const eq=el("span","","rich-equation math-equation");
      eq.append(mathSequence(block.tree)); box.append(eq);
    }
    else if (block.type === "equation") {
      const eq=el("span","","rich-equation");
      if(block.mode==="fraction") {
        const fraction=el("span","","rich-fraction");
        fraction.append(el("span",block.text),el("span",block.other)); eq.append(fraction);
      } else if(block.mode==="power" || block.mode==="subscript") {
        eq.append(document.createTextNode(block.text || ""),el(block.mode==="power"?"sup":"sub",block.other || ""));
      } else eq.textContent=block.text || "";
      box.append(eq);
    }
    return box;
  }
  function mathTemplate(type, size = 2) {
    const slot=()=>[""];
    switch(type) {
      case "fraction": return {type,num:slot(),den:slot()};
      case "linearFraction": return {type:"fraction",layout:"linear",num:slot(),den:slot()};
      case "skewFraction": return {type:"fraction",layout:"skew",num:slot(),den:slot()};
      case "noBarFraction": return {type:"fraction",layout:"no-bar",num:slot(),den:slot()};
      case "power": return {type,base:slot(),sup:slot()};
      case "sub": return {type,base:slot(),sub:slot()};
      case "scripts": return {type,base:slot(),sub:slot(),sup:slot()};
      case "prescript": return {type,base:slot(),sub:slot(),sup:slot()};
      case "root": return {type,body:slot()};
      case "nthroot": return {type,index:slot(),body:slot()};
      case "integral": case "sum": return {type,lower:slot(),upper:slot(),body:slot()};
      case "integralPlain": return {type:"operator",sign:"∫",body:slot()};
      case "doubleIntegral": return {type:"operator",sign:"∬",lower:slot(),upper:slot(),body:slot()};
      case "tripleIntegral": return {type:"operator",sign:"∭",lower:slot(),upper:slot(),body:slot()};
      case "contourIntegral": return {type:"operator",sign:"∮",lower:slot(),upper:slot(),body:slot()};
      case "product": return {type:"operator",sign:"∏",lower:slot(),upper:slot(),body:slot()};
      case "union": return {type:"operator",sign:"⋃",lower:slot(),upper:slot(),body:slot()};
      case "limit": return {type:"limit",name:"lim",lower:slot(),body:slot()};
      case "min": case "max": return {type:"limit",name:type,lower:slot(),body:slot()};
      case "bracket": return {type,left:"(",right:")",body:slot()};
      case "square": return {type:"bracket",left:"[",right:"]",body:slot()};
      case "absolute": return {type:"bracket",left:"|",right:"|",body:slot()};
      case "braces": return {type:"bracket",left:"{",right:"}",body:slot()};
      case "doubleBar": return {type:"bracket",left:"‖",right:"‖",body:slot()};
      case "angle": return {type:"bracket",left:"⟨",right:"⟩",body:slot()};
      case "matrix": return {type,cells:Array.from({length:size},()=>Array.from({length:size},slot))};
      case "matrixParen": return {type:"matrix",left:"(",right:")",cells:Array.from({length:size},()=>Array.from({length:size},slot))};
      case "matrixNone": return {type:"matrix",left:"",right:"",cells:Array.from({length:size},()=>Array.from({length:size},slot))};
      case "hat": case "bar": return {type,body:slot()};
      case "sin": case "cos": case "tan": case "log": case "ln": case "exp": return {type:"function",name:type,body:slot()};
      default: return {type:"root",body:slot()};
    }
  }
  function mathSequence(sequence, hooks = {}) {
    const line=el("span","","math-sequence");
    (sequence || []).forEach((part,index)=>{
      if(typeof part==="string") {
        if(!hooks.edit) {if(part) line.append(el("span",part,"math-text")); return;}
        const input=el("input","","math-slot");
        input.type="text"; input.value=part; input.placeholder="□"; input.setAttribute("aria-label","সমীকরণের অংশ");
        const fit=()=>{input.style.width=Math.max(1.6,Math.min(32,(input.value.length || 1)*.72+.8))+"em";};
        fit();
        input.addEventListener("focus",()=>hooks.focus?.({sequence,index,input}));
        input.addEventListener("input",()=>{sequence[index]=input.value;fit();});
        line.append(input);
        return;
      }
      if(!part || typeof part!=="object") return;
      const wrap=el("span","","math-structure math-"+part.type+(part.layout?" math-layout-"+part.layout:""));
      hooks.structures?.set(part,wrap);
      const child=(key,cls="")=>{
        const host=el("span","","math-part "+cls);
        host.append(mathSequence(part[key] || [""],hooks)); return host;
      };
      const mark=(value,cls="")=>el("span",value,"math-mark "+cls);
      switch(part.type) {
        case "fraction": wrap.append(child("num","math-numerator"),child("den","math-denominator")); break;
        case "power": case "sub": case "scripts": case "prescript": {
          if(part.type!=="prescript") wrap.append(child("base"));
          const scripts=el("span","","math-scripts");
          if(part.sup) scripts.append(child("sup","math-sup"));
          if(part.sub) scripts.append(child("sub","math-sub"));
          wrap.append(scripts);
          if(part.type==="prescript") wrap.append(child("base"));
          break;
        }
        case "root": case "nthroot":
          if(part.index) wrap.append(child("index","math-root-index"));
          wrap.append(mark("√","math-radical-sign"),child("body","math-root-body")); break;
        case "integral": case "sum":
          wrap.append(mark(part.type==="integral"?"∫":"∑","math-large-sign"),
            child("lower","math-lower"),child("upper","math-upper"),child("body","math-operand")); break;
        case "operator":
          wrap.append(mark(part.sign || "∑","math-large-sign"));
          if(part.lower && part.upper) wrap.append(child("lower","math-lower"),child("upper","math-upper"));
          else wrap.classList.add("math-operator-plain");
          wrap.append(child("body","math-operand"));break;
        case "limit":
          wrap.append(mark(part.name || "lim","math-limit-name"),child("lower","math-limit-lower"),child("body","math-limit-body"));break;
        case "bracket": wrap.append(mark(part.left || "(","math-delimiter"),child("body"),mark(part.right || ")","math-delimiter")); break;
        case "matrix": {
          const grid=el("span","","math-matrix-grid");
          const cols=part.cells?.[0]?.length || 2; grid.style.gridTemplateColumns="repeat("+cols+",auto)";
          (part.cells || []).forEach(row=>row.forEach(cell=>{
            const item=el("span","","math-matrix-cell");item.append(mathSequence(cell,hooks));grid.append(item);
          }));
          if(part.left!=="" ) wrap.append(mark(part.left ?? "[","math-delimiter"));
          wrap.append(grid);
          if(part.right!=="" ) wrap.append(mark(part.right ?? "]","math-delimiter"));
          break;
        }
        case "hat": case "bar": wrap.append(mark(part.type==="hat"?"ˆ":"¯","math-accent-mark"),child("body")); break;
        case "function": wrap.append(mark(part.name || "sin","math-function-name"),child("body")); break;
        default: break;
      }
      if(hooks.edit) {
        const remove=button("×",()=>{
          const at=sequence.indexOf(part); if(at<0)return;
          const left=typeof sequence[at-1]==="string" ? sequence[at-1] : "";
          const right=typeof sequence[at+1]==="string" ? sequence[at+1] : "";
          sequence.splice(at-1,3,left+right); hooks.refresh?.(sequence,Math.max(0,at-1));
        });
        remove.className="math-remove"; remove.setAttribute("aria-label","কাঠামো মুছুন"); wrap.append(remove);
      }
      line.append(wrap);
    });
    return line;
  }
  function equationEditor(body, prior) {
    let tree=Array.isArray(prior?.tree) ? structuredClone(prior.tree) : [""];
    if(!prior?.tree && prior?.text) {
      const type={fraction:"fraction",power:"power",subscript:"sub"}[prior.mode];
      if(type) {
        const node=mathTemplate(type);
        if(type==="fraction") {node.num=[prior.text];node.den=[prior.other || ""];}
        else {node.base=[prior.text];node[type==="power"?"sup":"sub"]=[prior.other || ""];}
        tree=["",node,""];
      } else tree=[prior.text];
    }
    body.classList.add("math-editor");
    const tab=el("div","","math-equation-tab");
    tab.append(el("span","Equation"));
    const ribbon=el("div","","math-ribbon");
    const canvas=el("div","","math-canvas");
    canvas.setAttribute("aria-label","সমীকরণ লেখার জায়গা");
    body.append(tab,ribbon,canvas);
    let active=null, structures=new Map();
    const placeGallery=(anchor,panel)=>{
      const rect=anchor.getBoundingClientRect();
      panel.style.position="fixed";panel.style.right="auto";
      const box=panel.getBoundingClientRect();
      panel.style.left=Math.max(8,Math.min(rect.left,window.innerWidth-box.width-8))+"px";
      const below=window.innerHeight-rect.bottom-8;
      panel.style.maxHeight=Math.max(90,Math.min(420,Math.max(below,rect.top-8)))+"px";
      panel.style.top=(below>=Math.min(box.height,420) ? rect.bottom : Math.max(8,rect.top-Math.min(box.height,420)))+"px";
    };
    const draw=(focusSeq=null,focusIndex=0,structure=null)=>{
      structures=new Map();
      canvas.replaceChildren(mathSequence(tree,{edit:true,structures,
        focus:slot=>{active=slot;},refresh:(seq,index)=>draw(seq,index)}));
      let input=structure ? structures.get(structure)?.querySelector("input") : null;
      if(!input && focusSeq) {
        const find=(seq,host)=>{
          if(seq===focusSeq) return [...host.children].filter(n=>n.classList.contains("math-slot"))[focusIndex] || null;
          return null;
        };
        const locate=(seq,host)=>{
          const direct=find(seq,host); if(direct)return direct;
          for(const part of seq) if(part && typeof part==="object") {
            const root=structures.get(part);
            for(const key of ["num","den","base","sup","sub","index","body","lower","upper"]) {
              if(!Array.isArray(part[key]))continue;
              const parts=[...root.querySelectorAll(".math-part")];
              for(const p of parts) {const line=p.firstElementChild;if(!line)continue;const result=locate(part[key],line);if(result && part[key]===focusSeq)return result;}
            }
          }
          return null;
        };
        input=locate(tree,canvas.firstElementChild);
      }
      if(input) {input.focus();input.setSelectionRange(input.value.length,input.value.length);}
      else active=null;
    };
    const insertText=text=>{
      if(!active || !active.input.isConnected) {canvas.querySelector("input")?.focus();}
      if(!active)return;
      active.input.setRangeText(text,active.input.selectionStart,active.input.selectionEnd,"end");
      active.input.dispatchEvent(new Event("input",{bubbles:true}));active.input.focus();
    };
    const insertStructure=(type,size)=>{
      if(!active || !active.input.isConnected) canvas.querySelector("input")?.focus();
      if(!active)return;
      const {sequence,index,input}=active;
      const before=input.value.slice(0,input.selectionStart), after=input.value.slice(input.selectionEnd);
      const node=mathTemplate(type,size);
      if(input.selectionStart!==input.selectionEnd) {
        const key=["power","sub","scripts"].includes(type)?"base":type==="fraction"?"num":"body";
        if(node[key]) node[key]=[input.value.slice(input.selectionStart,input.selectionEnd)];
      }
      sequence.splice(index,1,before,node,after);draw(null,0,node);
    };
    const symbolSets={
      "Basic Math":Array.from("+−±∓×÷=≠≈≡≤≥<>∞∂∇√∝"),
      "Greek Letters · Lowercase":Array.from("αβγδεζηθικλμνξοπρστυφχψω"),
      "Greek Letters · Uppercase":Array.from("ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ"),
      "Letter-Like Symbols":Array.from("ℂℕℚℝℤℓℏ℘ℜℑℵℵ℧"),
      "Binary Operators":Array.from("⊕⊖⊗⊘⊙∧∨∩∪⋅⋆⋄∘∗⊎"),
      "Relational Operators":Array.from("=≠≈≅≃≡≤≥≪≫∼∝∈∉⊂⊃⊆⊇"),
      "Arrows":Array.from("←↑→↓↔↕⇐⇑⇒⇓⇔↦⟶⟹"),
      "Geometry":Array.from("∠∟⊥∥△□°′″≅∼"),
      "Set Theory":Array.from("∅∈∉∋⊂⊃⊆⊇∪∩∖∀∃∄"),
      "Scripts":Array.from("ℬℰℱℋℐℒℳℛℯℊℴ"),
      "Fraktur":Array.from("𝔄𝔅ℭ𝔇𝔈𝔉𝔊ℌ𝔍𝔎𝔏𝔐"),
      "Double-Struck":Array.from("ℂℕℚℝℤ𝔸𝔹𝔻𝔼𝔽𝔾")
    };
    const recent=[];
    const symbolsGroup=el("div","","math-ribbon-group math-symbols-group");
    const symbolPicker=el("div","","math-symbol-picker");
    const symbolButtons=el("div","","math-symbol-grid");
    const symbolMenu=el("details","","math-symbol-menu");
    const symbolArrow=el("summary","▾");symbolArrow.title="More Symbols";symbolArrow.setAttribute("aria-label","More Symbols");
    const symbolPanel=el("div","","math-symbol-panel");
    const category=el("select");category.setAttribute("aria-label","Symbol set");
    ["Recent",...Object.keys(symbolSets)].forEach(name=>{const option=el("option",name);option.value=name;category.append(option);});
    category.value="Basic Math";
    const allSymbols=el("div","","math-symbol-grid math-symbol-expanded");
    const chooseSymbol=s=>{insertText(s);const old=recent.indexOf(s);if(old>=0)recent.splice(old,1);recent.unshift(s);if(recent.length>18)recent.pop();symbolMenu.open=false;};
    const fillSymbols=(host,items)=>host.replaceChildren(...items.map(s=>{
      const b=button(s,()=>chooseSymbol(s));b.title=s;b.setAttribute("aria-label",s);return b;
    }));
    fillSymbols(symbolButtons,symbolSets["Basic Math"].slice(0,18));
    fillSymbols(allSymbols,symbolSets["Basic Math"]);
    category.addEventListener("change",()=>fillSymbols(allSymbols,category.value==="Recent"?recent:(symbolSets[category.value] || [])));
    symbolMenu.addEventListener("toggle",()=>{
      if(symbolMenu.open) {
        if(category.value==="Recent")fillSymbols(allSymbols,recent);
        placeGallery(symbolArrow,symbolPanel);
      }
    });
    symbolPanel.append(category,allSymbols);symbolMenu.append(symbolArrow,symbolPanel);
    symbolPicker.append(symbolButtons,symbolMenu);
    symbolsGroup.append(symbolPicker,el("small","Symbols"));ribbon.append(symbolsGroup);
    const structuresGroup=el("div","","math-ribbon-group math-structures-group");
    const items=el("div","","math-ribbon-items");
    const galleries=[
      ["Fraction","a/b",[["Stacked Fraction","fraction"],["Skewed Fraction","skewFraction"],["Linear Fraction","linearFraction"],["No Bar Fraction","noBarFraction"]]],
      ["Script","xⁿ",[["Superscript","power"],["Subscript","sub"],["Subscript–Superscript","scripts"],["Left Subscript–Superscript","prescript"]]],
      ["Radical","√x",[["Square Root","root"],["Root with Degree","nthroot"]]],
      ["Integral","∫",[["Integral","integralPlain"],["Integral with Limits","integral"],["Double Integral","doubleIntegral"],["Triple Integral","tripleIntegral"],["Contour Integral","contourIntegral"]]],
      ["Large Operator","∑",[["Summation","sum"],["Product","product"],["Union","union"]]],
      ["Bracket","( )",[["Parentheses","bracket"],["Square Brackets","square"],["Braces","braces"],["Absolute Value","absolute"],["Double Bars","doubleBar"],["Angle Brackets","angle"]]],
      ["Function","sin",[["sin","sin"],["cos","cos"],["tan","tan"],["exp","exp"]]],
      ["Accent","x̂",[["Hat","hat"],["Bar","bar"]]],
      ["Limit and Log","lim",[["Limit","limit"],["Minimum","min"],["Maximum","max"],["Log","log"],["Natural Log","ln"]]],
      ["Operator","⊕",[["Sum","sum"],["Product","product"],["Integral","integralPlain"],["Union","union"]]],
      ["Matrix","▦",[["2 × 2 Matrix","matrix",2],["3 × 3 Matrix","matrix",3],["Parentheses","matrixParen",2],["Empty Delimiters","matrixNone",2]]]
    ];
    galleries.forEach(([name,icon,choices])=>{
      const menu=el("details","","math-gallery");
      const summary=el("summary");
      const iconNode=el("span",icon,"math-gallery-icon");
      const exampleType=choices[0][1], exampleSize=choices[0][2];
      const exampleNode=mathTemplate(exampleType,exampleSize);
      const examples={num:"a",den:"b",base:"x",sup:"n",sub:"i",index:"n",body:"x",lower:"a",upper:"b"};
      Object.entries(examples).forEach(([key,value])=>{if(Array.isArray(exampleNode[key]))exampleNode[key]=[value];});
      iconNode.replaceChildren(mathSequence([exampleNode]));
      summary.append(iconNode,el("span",name+" ▾"));summary.title=name;
      const panel=el("div","","math-gallery-panel");
      panel.append(el("strong","Built-In","math-gallery-heading"));
      choices.forEach(([label,type,size])=>{
        const b=button("",()=>{menu.open=false;insertStructure(type,size);});
        const sample=mathTemplate(type,size);
        const samples={num:"a",den:"b",base:"x",sup:"n",sub:"i",index:"n",body:"x",lower:"a",upper:"b"};
        Object.entries(samples).forEach(([key,value])=>{if(Array.isArray(sample[key]))sample[key]=[value];});
        if(sample.cells) sample.cells=sample.cells.map((row,i)=>row.map((_,j)=>[String.fromCharCode(97+i*row.length+j)]));
        const example=el("span","","math-gallery-example");example.append(mathSequence([sample]));
        b.append(example,el("span",label));
        panel.append(b);
      });
      menu.addEventListener("toggle",()=>{
        if(menu.open) {
          ribbon.querySelectorAll("details[open]").forEach(d=>{if(d!==menu)d.open=false;});
          placeGallery(summary,panel);
        }
      });
      menu.append(summary,panel);items.append(menu);
    });
    structuresGroup.append(items,el("small","Structures"));ribbon.append(structuresGroup);
    draw(); canvas.querySelector("input")?.focus();
    const hasText=seq=>seq.some(p=>typeof p==="string" ? p.trim() : p && Object.values(p).some(v=>
      Array.isArray(v) && (Array.isArray(v[0]) ? v.some(row=>row.some(hasText)) : hasText(v))));
    return ()=>hasText(tree) ? ({type:"equation",tree}) : null;
  }
  function editor(type, prior, done) {
    const dialog = el("dialog", "", "rich-editor-dialog");
    const title = { mcq:"বহুনির্বাচনি প্রশ্ন", table:"টেবিল", image:"ছবি", drawing:"নিজস্ব চিত্র", equation:"সমীকরণ" }[type];
    const head = el("h3", title);
    const body = el("div", "", "rich-editor-body");
    const footer = el("div", "", "rich-dialog-actions");
    let read = () => null;
    const field = (label, value = "", kind = "text") => {
      const wrap = el("label", label);
      const input = el("input"); input.type = kind; input.value = value; wrap.append(input); body.append(wrap); return input;
    };
    if (type === "mcq") {
      const inputs = Array.from({length:4}, (_,i) => field("কখগঘ"[i] + " বিকল্প", prior?.options?.[i] || ""));
      read = () => ({type, options: inputs.map(i => i.value.trim()).filter(Boolean)});
    } else if (type === "table") {
      const rows = field("সারি", prior?.cells?.length || 2, "number");
      const cols = field("কলাম", prior?.cells?.[0]?.length || 2, "number");
      rows.min=1; rows.max=12; cols.min=1; cols.max=8;
      read=()=>{
        const r=Math.max(1,Math.min(12,Math.round(Number(rows.value)||1)));
        const c=Math.max(1,Math.min(8,Math.round(Number(cols.value)||1)));
        return {...prior,type,align:prior?.align || "left",cellAlign:prior?.cellAlign || "left",
          cells:Array.from({length:r},(_,i)=>Array.from({length:c},(_,j)=>prior?.cells?.[i]?.[j] || ""))};
      };
    } else if (type === "image") {
      const file=field("ছবি নির্বাচন করুন", "", "file"); file.accept="image/png,image/jpeg,image/webp";
      const caption=field("ছবির নিচের লেখা",prior?.caption || "");
      let src=prior?.src || "", pending=false;
      file.addEventListener("change", async () => {
        const f=file.files[0]; if(!f) return;
        pending=true;
        try {
          const bitmap=await createImageBitmap(f);
          const scale=Math.min(1,800/bitmap.width,600/bitmap.height);
          const canvas=el("canvas"); canvas.width=Math.max(1,Math.round(bitmap.width*scale)); canvas.height=Math.max(1,Math.round(bitmap.height*scale));
          const ctx=canvas.getContext("2d"); ctx.fillStyle="#fff"; ctx.fillRect(0,0,canvas.width,canvas.height); ctx.drawImage(bitmap,0,0,canvas.width,canvas.height); bitmap.close();
          src=canvas.toDataURL("image/jpeg",.78);
        } catch { src=""; } finally { pending=false; }
      });
      read=()=>!pending && src ? ({...prior,type,src,caption:caption.value.trim(),width:prior?.width || 75,align:prior?.align || "left"}) : null;
    } else if (type === "equation") {
      read=equationEditor(body,prior);
      dialog.classList.add("math-editor-dialog");
    } else if (type === "drawing") {
      let shapes=structuredClone(prior?.shapes || []), tool="line", start=null, selected=-1;
      const tools=el("div","","rich-symbols"); body.append(tools);
      const label=field("লেবেলের লেখা", "");
      const canvas=el("div","","rich-drawing-canvas"); body.append(canvas);
      const redraw=()=>{canvas.replaceChildren(drawing(shapes));};
      [["কলম","pen"],["রেখা","line"],["তীর","arrow"],["বৃত্ত","circle"],["আয়তক্ষেত্র","rect"],["লেখা","text"],["সরান","move"]].forEach(([name,key])=>tools.append(button(name,()=>{tool=key; [...tools.children].forEach(b=>b.classList.remove("active")); tools.children[[...tools.children].findIndex(b=>b.textContent===name)]?.classList.add("active");})));
      tools.append(button("শেষটি বাদ",()=>{shapes.pop();redraw();}));
      const size=field("শেষ চিত্রের আকার",100,"range");size.min=50;size.max=150;
      size.addEventListener("change",()=>{
        const s=shapes[shapes.length-1]; if(!s)return;
        const factor=Number(size.value)/100;
        if(s.type==="pen") (s.points||[]).forEach(p=>{p.x=s.x+(p.x-s.x)*factor;p.y=s.y+(p.y-s.y)*factor;});
        else if(s.type!=="text"){s.w*=factor;s.h*=factor;}
        size.value=100;redraw();
      });
      const pos=e=>{const r=canvas.querySelector("svg").getBoundingClientRect();return {x:(e.clientX-r.left)*360/r.width,y:(e.clientY-r.top)*180/r.height};};
      canvas.addEventListener("pointerdown",e=>{
        const p=pos(e); canvas.setPointerCapture(e.pointerId);
        if(tool==="move") {selected=Number(e.target.closest("[data-shape-index]")?.dataset.shapeIndex ?? -1);start=p;return;}
        if(tool==="text") {if(label.value.trim()) shapes.push({type:tool,...p,text:label.value.trim()});redraw();return;}
        start=p; shapes.push(tool==="pen" ? {type:tool,...p,points:[{...p}]} : {type:tool,...p,w:0,h:0}); selected=shapes.length-1; redraw();
      });
      canvas.addEventListener("pointermove",e=>{
        if(!start) return; const p=pos(e), s=shapes[selected]; if(!s)return;
        if(tool==="move"){
          const dx=p.x-start.x,dy=p.y-start.y;s.x+=dx;s.y+=dy;
          if(s.points) s.points.forEach(point=>{point.x+=dx;point.y+=dy;});
          start=p;
        }
        else if(tool==="pen") s.points.push(p);
        else {s.w=p.x-start.x;s.h=p.y-start.y;} redraw();
      });
      const end=()=>{start=null;selected=-1;};
      canvas.addEventListener("pointerup",end);canvas.addEventListener("pointercancel",end);
      redraw(); read=()=>shapes.length ? ({type,shapes}) : null;
    }
    const close=()=>{dialog.close();dialog.remove();};
    footer.append(button("বাতিল",close),button("যুক্ত করুন",()=>{
      const value=read(); if(!value || (type==="mcq" && value.options.length<2)) return;
      done(value);close();
    }));
    dialog.append(head,body,footer); document.body.append(dialog);
    dialog.addEventListener("cancel",()=>dialog.remove()); dialog.showModal();
  }
  function attach(row, changed) {
    row._rich = {};
    row._richAlign = {};
    let activeTable=null;
    let activeImage=null;
    let target="text";
    const controls=el("div","","rich-question-tools");
    const toggle=el("button","টুলস","rich-toggle"); toggle.type="button"; toggle.setAttribute("aria-pressed","false");
    const menu=el("details","","question-options");
    const menuLabel=el("summary","বিকল্প ▾");
    const menuItems=el("div","","question-options-items");
    const subOption=button("উপপ্রশ্ন",()=>{
      menu.open=false;
      if(row.querySelector(".creative-check").checked) row.querySelector(".creative-fields .subquestion textarea")?.focus();
      else addRegularSubquestion(row,true);
      changed();
    });
    const creativeOption=button("সৃজনশীল",()=>{
      menu.open=false;
      const isCreative=row.querySelector(".creative-check").checked && row.dataset.passage!=="true";
      setCreativeMode(row,!isCreative);
      changed();
    });
    const passageOption=button("অনুচ্ছেদ",()=>{
      menu.open=false;
      if(!englishPaper)return;
      setPassageMode(row,row.dataset.passage!=="true");
      changed();
    });
    row._refreshLanguageMode=english=>{
      passageOption.hidden=!english;passageOption.disabled=!english;
    };
    row._refreshLanguageMode(englishPaper);
    row._refreshQuestionMode=()=>{
      const passage=row.dataset.passage==="true";
      creativeOption.setAttribute("aria-pressed",String(row.querySelector(".creative-check").checked && !passage));
      passageOption.setAttribute("aria-pressed",String(passage));
    };
    row._refreshQuestionMode();
    toggle.addEventListener("click",()=>{menu.open=false;});
    menuItems.append(toggle,subOption,creativeOption,passageOption);menu.append(menuLabel,menuItems);
    menu.addEventListener("focusout",()=>setTimeout(()=>{if(!menu.contains(document.activeElement))menu.open=false;},0));
    const ribbon=el("div","","rich-ribbon"); ribbon.hidden=true;
    const preview=el("div","","rich-previews");
    const fieldFor=key=>key==="text"?row.querySelector(".question-text"):key==="stimulus"?row.querySelector(".stimulus"):
      key.startsWith("sub")?row.querySelectorAll(".creative-fields .subquestion textarea")[Number(key.slice(3))]:
      row.querySelectorAll(".extra-subquestion textarea")[Number(key.slice(5))];
    const currentTarget=()=>{
      if(!fieldFor(target) || (target==="text" && row.querySelector(".creative-check").checked) ||
        (target!=="text" && target!=="stimulus" && fieldFor(target).getClientRects().length===0))
        target=row.querySelector(".creative-check").checked?"stimulus":"text";
      if(target==="stimulus" && !row.querySelector(".creative-check").checked) target="text";
      return target;
    };
    const redraw=()=>{
      preview.replaceChildren();
      Object.entries(row._rich).forEach(([key,blocks])=>blocks.forEach((block,index)=>{
        const item=el("div","","rich-preview-item");
        const content=renderBlock(block,false,row._richAlign[key]);
        if(block.type==="table"){
          content.querySelectorAll("tr").forEach((tr,i)=>tr.querySelectorAll("td").forEach((td,j)=>{
            const input=el("input");input.type="text";input.className="rich-table-cell";input.value=block.cells[i][j] || "";
            input.setAttribute("aria-label","সারি "+(i+1)+", কলাম "+(j+1));
            input.addEventListener("focus",()=>{target=key;activeTable=block;});
            input.addEventListener("input",()=>{block.cells[i][j]=input.value;changed();});
            td.replaceChildren(input);
          }));
        }
        item.append(content);
        if(block.type==="image"){
          const img=content.querySelector("img");
          const frame=el("div","","rich-image-frame");
          img.before(frame);frame.append(img);img.style.width="100%";img.style.margin="0";imageLayout(frame,block);
          frame.classList.toggle("is-selected",activeImage===block);
          const select=()=>{
            target=key;activeImage=block;
            preview.querySelectorAll(".rich-image-frame").forEach(n=>n.classList.toggle("is-selected",n===frame));
          };
          frame.tabIndex=0;frame.setAttribute("aria-label","ছবি নির্বাচন করুন");
          frame.addEventListener("click",select);frame.addEventListener("focus",select);
          frame.addEventListener("keydown",event=>{
            if(event.key==="Delete"){
              event.preventDefault();event.stopPropagation();
              row._rich[key].splice(index,1);activeImage=null;redraw();changed();fieldFor(key)?.focus();return;
            }
            if(!["ArrowLeft","ArrowRight"].includes(event.key))return;
            event.preventDefault();select();
            block.width=Math.max(10,Math.min(100,(Number(block.width)||75)+(event.key==="ArrowRight"?5:-5)));
            imageLayout(frame,block);changed();
          });
          [["tl",-1,-1],["tr",1,-1],["bl",-1,1],["br",1,1]].forEach(([corner,sx,sy])=>{
            const handle=el("span","","rich-image-handle "+corner);
            handle.setAttribute("aria-hidden","true");frame.append(handle);
            handle.addEventListener("pointerdown",event=>{
              event.preventDefault();event.stopPropagation();select();
              const startX=event.clientX,startY=event.clientY;
              const rect=frame.getBoundingClientRect(),parentWidth=frame.parentElement.getBoundingClientRect().width;
              if(!parentWidth || !rect.width)return;
              const ratio=rect.width/Math.max(1,rect.height);
              handle.setPointerCapture(event.pointerId);
              const move=e=>{
                const dx=(e.clientX-startX)*sx,dy=(e.clientY-startY)*sy*ratio;
                const delta=Math.abs(dx)>=Math.abs(dy)?dx:dy;
                block.width=Math.round(Math.max(10,Math.min(100,(rect.width+delta)/parentWidth*100)));
                imageLayout(frame,block);
              };
              const end=()=>{
                handle.removeEventListener("pointermove",move);handle.removeEventListener("pointerup",end);
                handle.removeEventListener("pointercancel",end);changed();
              };
              handle.addEventListener("pointermove",move);handle.addEventListener("pointerup",end);handle.addEventListener("pointercancel",end);
            });
          });
        }
        if(block.type!=="image")item.append(button("এডিট",()=>editor(block.type,block,value=>{row._rich[key][index]=value;redraw();changed();})),
          button("মুছুন",()=>{row._rich[key].splice(index,1);redraw();changed();}));
        preview.append(item);
      }));
    };
    const insert=(type,initial=null)=>{const destination=currentTarget();editor(type,initial,value=>{(row._rich[destination] ||= []).push(value);if(type==="table")activeTable=value;if(type==="image")activeImage=value;redraw();changed();});};
    const group=el("div","","rich-ribbon-group");
    const imageSelection=()=>{
      const key=currentTarget(),blocks=row._rich[key] || [];
      const images=blocks.filter(b=>b.type==="image");
      const image=images.includes(activeImage)?activeImage:images[images.length-1];
      return image?{key,image,index:blocks.indexOf(image)}:null;
    };
    const alignmentMenu=el("details","","rich-equation-menu rich-alignment-menu");
    const alignmentSummary=el("summary");
    alignmentSummary.append(el("span","≡","rich-tool-icon"),el("span","অ্যালাইন ▾"));
    const alignmentPanel=el("div","","rich-alignment-panel");
    const alignChoices=[["বামে","left"],["মাঝে","center"],["ডানে","right"],["জাস্টিফাই","justify"]];
    const tableForTarget=()=>{
      const tables=(row._rich[currentTarget()] || []).filter(b=>b.type==="table");
      return tables.includes(activeTable)?activeTable:tables[tables.length-1];
    };
    const alignmentGroup=(label,choices,apply)=>{
      const group=el("div","","rich-alignment-group");group.append(el("strong",label));
      choices.forEach(([name,value])=>group.append(button(name,()=>{
        if(apply(value)!==false){alignmentMenu.open=false;changed();}
      })));
      alignmentPanel.append(group);
    };
    alignmentGroup("লেখা",alignChoices,value=>{
      const key=currentTarget();row._richAlign[key]=value;
      const field=fieldFor(key);if(field)field.style.textAlign=value;
      redraw();
    });
    alignmentGroup("টেবিলের অবস্থান",alignChoices.slice(0,3),value=>{
      const table=tableForTarget();if(!table)return false;
      table.align=value;redraw();
    });
    alignmentGroup("টেবিলের লেখা",alignChoices,value=>{
      const table=tableForTarget();if(!table)return false;
      table.cellAlign=value;redraw();
    });
    alignmentGroup("ছবির অবস্থান",alignChoices.slice(0,3),value=>{
      const selected=imageSelection();if(!selected)return false;
      selected.image.align=value;activeImage=selected.image;redraw();
    });
    alignmentMenu.append(alignmentSummary,alignmentPanel);
    [["▤","MCQ","mcq"],["▦","টেবিল","table"],["▧","ছবি","image"],["✎","চিত্র আঁকুন","drawing"]].forEach(([icon,name,type])=>{
      const b=button("",()=>insert(type)); b.append(el("span",icon,"rich-tool-icon"),el("span",name)); group.append(b);
    });
    const equationMenu=el("details","","rich-equation-menu");
    const equationSummary=el("summary");equationSummary.append(el("span","∑","rich-tool-icon"),el("span","Equation ▾"));
    const equationGallery=el("div","","rich-equation-gallery");
    const openEquation=tree=>{equationMenu.open=false;insert("equation",tree ? {type:"equation",tree} : null);};
    equationGallery.append(button("Insert New Equation",()=>openEquation()),el("strong","Built-In"));
    const builtins=[
      ["Area of Circle",["A = πr²"]],
      ["Pythagorean Theorem",["a² + b² = c²"]],
      ["Binomial Theorem",["(a + b)² = a² + 2ab + b²"]],
      ["Quadratic Formula",["x = ",{type:"fraction",num:["−b ± ",{type:"root",body:["b² − 4ac"]},""],den:["2a"]},""]]
    ];
    builtins.forEach(([name,tree])=>{
      const b=button("",()=>openEquation(tree));
      const preview=el("span","","math-equation");preview.append(mathSequence(tree));
      b.append(preview,el("small",name));equationGallery.append(b);
    });
    equationMenu.append(equationSummary,equationGallery);group.append(equationMenu);
    const symbolMenu=el("details","","rich-symbol-menu");
    const symbolSummary=el("summary");
    symbolSummary.append(el("span","Ω","rich-tool-icon"),el("span","প্রতীক ▾"));
    const symbolGallery=el("div","","rich-symbol-gallery");
    const symbolGrid=el("div","","rich-word-symbol-grid");
    const insertSymbol=s=>{
      const field=fieldFor(currentTarget());
      symbolMenu.open=false;
      if(!field)return;
      const start=field.selectionStart, end=field.selectionEnd;
      field.focus(); field.setRangeText(s,start,end,"end");
      field.dispatchEvent(new Event("input",{bubbles:true}));
    };
    const makeSymbol=(s,action)=>{
      const b=button(s,action); b.title=s; b.setAttribute("aria-label",s); return b;
    };
    symbols.slice(0,20).forEach(s=>symbolGrid.append(makeSymbol(s,()=>insertSymbol(s))));
    const moreSymbols=()=>{
      symbolMenu.open=false;
      const dialog=el("dialog","","rich-editor-dialog rich-word-symbol-dialog");
      const head=el("h3","প্রতীক");
      const category=el("select"); category.setAttribute("aria-label","প্রতীকের বিভাগ");
      const sets={
        "Basic Math":Array.from("+−±∓×÷=≠≈≡≤≥<>∞∂∇√∝"),
        "Greek Letters":Array.from("αβγδεζηθικλμνξοπρστυφχψωΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ"),
        "Arrows":Array.from("←↑→↓↔↕⇐⇑⇒⇓⇔↦⟶⟹"),
        "Geometry":Array.from("∠∟⊥∥△□°′″≅∼"),
        "Set Theory":Array.from("∅∈∉∋⊂⊃⊆⊇∪∩∖∀∃∄"),
        "Currency":Array.from("৳$€£¥₹¢₽"),
        "Superscripts and Subscripts":Array.from("⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉")
      };
      Object.keys(sets).forEach(name=>{const o=el("option",name);o.value=name;category.append(o);});
      const grid=el("div","","rich-word-symbol-grid");
      const selected=el("div","","rich-symbol-selected");
      let chosen="";
      const accept=button("ইনসার্ট",()=>{if(chosen){dialog.close();dialog.remove();insertSymbol(chosen);}});
      accept.disabled=true;
      const fill=()=>{
        chosen="";accept.disabled=true;selected.textContent="";
        grid.replaceChildren(...sets[category.value].map(s=>{
          const b=makeSymbol(s,()=>{
            chosen=s;selected.textContent=s;accept.disabled=false;
            grid.querySelectorAll("button").forEach(n=>n.classList.toggle("active",n===b));
          });
          b.addEventListener("dblclick",()=>{chosen=s;accept.click();});return b;
        }));
      };
      category.addEventListener("change",fill);fill();
      const footer=el("div","","rich-dialog-actions");
      footer.append(accept,button("বাতিল",()=>{dialog.close();dialog.remove();}));
      dialog.append(head,category,grid,selected,footer);document.body.append(dialog);
      dialog.addEventListener("cancel",()=>dialog.remove());dialog.showModal();
    };
    symbolGallery.append(el("strong","সাধারণ প্রতীক"),symbolGrid,button("আরও প্রতীক…",moreSymbols));
    symbolMenu.append(symbolSummary,symbolGallery);group.append(symbolMenu);
    group.append(alignmentMenu);
    ribbon.append(group);
    let fieldShell=null;
    const unmountField=()=>{
      if(!fieldShell)return;
      const field=fieldShell.querySelector("textarea");
      controls.append(ribbon,preview);
      if(field)fieldShell.replaceWith(field); else fieldShell.remove();
      fieldShell=null;
    };
    const mountField=()=>{
      const field=fieldFor(currentTarget());
      if(!field || fieldShell?.contains(field))return;
      const focused=document.activeElement===field;
      const start=field.selectionStart, end=field.selectionEnd;
      unmountField();
      fieldShell=el("div","","rich-field-shell");
      field.before(fieldShell);
      fieldShell.append(ribbon,field,preview);
      if(focused){field.focus();field.setSelectionRange(start,end);}
    };
    const setToolsOpen=open=>{
      ribbon.hidden=!open;toggle.setAttribute("aria-pressed",String(open));
      if(open)mountField(); else unmountField();
    };
    row._ensurePassageOptions=sub=>{
      if(sub.querySelector(".passage-question-options"))return;
      const options=el("details","","question-options passage-question-options");
      const summary=el("summary","বিকল্প ▾");
      const items=el("div","","question-options-items");
      items.append(button("টুলস",()=>{
        options.open=false;
        const index=[...row.querySelectorAll(".creative-fields .subquestion")].indexOf(sub);
        const key="sub"+index,closing=!ribbon.hidden && target===key;
        target=key;setToolsOpen(!closing);
      }),button("প্রশ্ন যোগ",()=>{
        options.open=false;sub.querySelector(".add-inline-question")?.click();
      }));
      options.append(summary,items);
      options.addEventListener("focusout",()=>setTimeout(()=>{if(!options.contains(document.activeElement))options.open=false;},0));
      const remove=sub.querySelector(".remove");
      if(remove)remove.before(options);else sub.append(options);
    };
    toggle.addEventListener("click",()=>setToolsOpen(ribbon.hidden));
    row.addEventListener("focusin",e=>{
      if(e.target===row.querySelector(".question-text"))target="text";
      else if(e.target===row.querySelector(".stimulus"))target="stimulus";
      else {
        const sub=[...row.querySelectorAll(".creative-fields .subquestion textarea")].indexOf(e.target);
        const extra=[...row.querySelectorAll(".extra-subquestion textarea")].indexOf(e.target);
        if(sub>=0)target="sub"+sub; else if(extra>=0)target="extra"+extra;
      }
      if(!ribbon.hidden && e.target===fieldFor(target) && !fieldShell?.contains(e.target))mountField();
    });
    const wrap=row.querySelector(".question-input-wrap");
    const addSub=wrap.querySelector(".add-subquestion");
    const actions=el("div","","question-inline-actions");
    wrap.append(actions); actions.append(menu);
    row._placeRichToggle=creative=>{
      if(creative) row.querySelector(".question-main .remove").before(menu);
      else actions.append(menu);
      creativeOption.setAttribute("aria-pressed",String(creative && row.dataset.passage!=="true"));
      if(!ribbon.hidden)queueMicrotask(mountField);
    };
    row._placeRichToggle(row.querySelector(".creative-check").checked);
    controls.append(ribbon,preview); row.append(controls);
    row._restoreRich=(data,align)=>{row._rich=data && typeof data==="object" ? structuredClone(data) : {};row._richAlign=align && typeof align==="object"?{...align}:{};
      Object.entries(row._richAlign).forEach(([key,value])=>{const field=fieldFor(key);if(field)field.style.textAlign=value;});
      setToolsOpen(Object.values(row._rich).some(a=>a.length)||Object.keys(row._richAlign).length>0);redraw();};
  }
  function appendPrint(container,row,key,english=false) {
    for(const block of row._rich?.[key] || []) {
      const node=renderBlock(block,english,row._richAlign?.[key]); node.classList.add("print-rich-block"); container.append(node);
    }
  }
  window.QuestionPaperRich={attach,appendPrint};
})();
