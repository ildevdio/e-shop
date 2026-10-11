const fs = require('fs');

const filePath = 'C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx';
const content = fs.readFileSync(filePath, 'utf8');

// Find the <div> that contains the "Rota" label
const searchStr = '<label className="text-sm font-bold block mb-2 text-ecom-text uppercase text-[11px] tracking-[0.15em]">\n                        Rota';
const startIdx = content.indexOf(searchStr);
if (startIdx === -1) {
    console.error("Label not found");
    process.exit(1);
}

// Find the opening <div> before this label
let divStart = content.lastIndexOf('<div>', startIdx);
if (divStart === -1) {
    console.error("Opening div not found");
    process.exit(1);
}

// Find the matching closing </div>)}
let braceCount = 0;
let inJsx = false;
let endIdx = -1;
for (let i = divStart; i < content.length; i++) {
    const ch = content[i];
    const next = content[i+1];
    
    if (content[i] === '{' && !inJsx) braceCount++;
    else if (content[i] === '}' && !inJsx) braceCount--;
    else if (content[i] === '<' && content[i+1] !== '/' && content[i+1] !== '*') inJsx = true;
    else if (content[i] === '>' && inJsx) inJsx = false;
    
    if (braceCount === 0 && i > divStart) {
        const endIdx = i + 1;
        const oldBlock = content.substring(divStart, endIdx);
        console.log("Replacing block length:", endIdx - divStart);
        
        const newBlock = `<p className="text-xs text-ecom-muted mt-2">\n                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).\n                        O frete será cobrado em dobro (ida + volta).\n                      </p>`;
        
        const newContent = content.substring(0, divStart) + newBlock + content.substring(divStart + (content.length - divStart - (content.length - endIdx)));
        
        require('fs').writeFileSync('C:\\Users\\geral\\Desktop\\Projetos\\CLIENTES\\Multigranno\\FocusEshop.Ui\\src\\pages\\Tabela.tsx', content.substring(0, divStart) + `<p className="text-xs text-ecom-muted mt-2">\n                        Esta loja oferece frete ida e volta (entrega + coleta/retorno).\n                        O frete será cobrado em dobro (ida + volta).\n                      </p>` + content.substring(divStart + (content.length - divStart - (content.length - endIdx))), 'utf8');
        
        console.log("Done");
        process.exit(0);
    }
}
console.error("Could not find matching brace");
process.exit(1);