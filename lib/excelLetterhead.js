// Office header/footer drawings repeat the real stationery without moving cells, filters or formulas.
const JSZip = require('jszip');

const relationshipNamespace = 'http://schemas.openxmlformats.org/package/2006/relationships';
const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

function drawingXml(width, headerHeight, footerHeight) {
    const shape = (id, image, number, height) => `<v:shape id="${id}" o:spid="_x0000_s${number}" type="#_x0000_t75" style="position:absolute;margin-left:0;margin-top:0;width:${width}pt;height:${height}pt;z-index:1"><v:imagedata o:relid="${image}" o:title="Observer letterhead"/><o:lock v:ext="edit" rotation="t"/></v:shape>`;
    return `<?xml version="1.0" encoding="UTF-8"?><xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t75" coordsize="21600,21600" o:spt="75" o:preferrelative="t" path="m@4@5l@4@11@9@11@9@5xe" filled="f" stroked="f"><v:stroke joinstyle="miter"/><v:formulas><v:f eqn="if lineDrawn pixelLineWidth 0"/><v:f eqn="sum @0 1 0"/><v:f eqn="sum 0 0 @1"/><v:f eqn="prod @2 1 2"/><v:f eqn="prod @3 21600 pixelWidth"/><v:f eqn="prod @3 21600 pixelHeight"/><v:f eqn="sum @0 0 1"/><v:f eqn="prod @6 1 2"/><v:f eqn="prod @7 21600 pixelWidth"/><v:f eqn="sum @8 21600 0"/><v:f eqn="prod @7 21600 pixelHeight"/><v:f eqn="sum @10 21600 0"/></v:formulas><v:path o:extrusionok="f" gradientshapeok="t" o:connecttype="rect"/><o:lock v:ext="edit" aspectratio="t"/></v:shapetype>${shape('CH', 'rIdHeader', 1025, headerHeight)}${shape('CF', 'rIdFooter', 1026, footerHeight)}</xml>`;
}

async function brandExcelBuffer(buffer, header, footer) {
    const zip = await JSZip.loadAsync(buffer);
    zip.file('xl/media/observer-letterhead-header.png', header);
    zip.file('xl/media/observer-letterhead-footer.png', footer);
    const sheets = Object.keys(zip.files).filter(name => /^xl\/worksheets\/sheet\d+\.xml$/.test(name));
    for (const [index, name] of sheets.entries()) {
        let xml = await zip.file(name).async('string');
        const lastColumn = /<dimension\s+ref="(?:[A-Z]+\d+:)?([A-Z]+)\d+"/.exec(xml)?.[1] ?? 'H';
        const columnCount = [...lastColumn].reduce((count, letter) => count * 26 + letter.charCodeAt(0) - 64, 0);
        const landscape = columnCount > 7;
        const width = (landscape ? 841.89 : 595.28) - 4;
        const headerHeight = width * 200 / 1240, footerHeight = width / 10;
        const margins = `<pageMargins left="0.394" right="0.394" top="${((headerHeight + 6) / 72).toFixed(3)}" bottom="${((footerHeight + 18) / 72).toFixed(3)}" header="0.08" footer="0.08"/>`;
        const setup = `<pageSetup paperSize="9" orientation="${landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>`;
        const hf = '<headerFooter differentOddEven="0" differentFirst="0" scaleWithDoc="0" alignWithMargins="0"><oddHeader>&amp;C&amp;G</oddHeader><oddFooter>&amp;C&amp;G</oddFooter></headerFooter>';
        xml = xml.replace(/<pageMargins\b[^>]*\/>/, margins);
        if (!xml.includes('<pageMargins')) xml = xml.replace('</sheetData>', '</sheetData>' + margins);
        xml = xml.replace(/<pageSetup\b[^>]*(?:\/>|>[\s\S]*?<\/pageSetup>)/, setup);
        if (!xml.includes('<pageSetup')) xml = xml.replace(margins, margins + setup);
        xml = xml.replace(/<headerFooter\b[^>]*(?:\/>|>[\s\S]*?<\/headerFooter>)/, hf);
        if (!xml.includes('<headerFooter')) xml = xml.replace(setup, setup + hf);
        // fitToPage tells Excel that fitToWidth is intentional rather than a stale scale value.
        if (/<pageSetUpPr\b/.test(xml)) xml = xml.replace(/<pageSetUpPr\b[^>]*\/>/, '<pageSetUpPr fitToPage="1"/>');
        else if (/<sheetPr\b[^>]*\/>/.test(xml)) xml = xml.replace(/<sheetPr\b([^>]*)\/>/, '<sheetPr$1><pageSetUpPr fitToPage="1"/></sheetPr>');
        else if (/<sheetPr\b/.test(xml)) xml = xml.replace('</sheetPr>', '<pageSetUpPr fitToPage="1"/></sheetPr>');
        else xml = xml.replace(/(<worksheet\b[^>]*>)/, '$1<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
        const drawingName = `observerLetterhead${index + 1}.vml`;
        const drawingLink = '<legacyDrawingHF r:id="rIdObserverLetterhead"/>';
        xml = xml.replace(/<legacyDrawingHF\b[^>]*\/>/g, '');
        const following = /<(?:picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b/;
        xml = following.test(xml) ? xml.replace(following, match => drawingLink + match) : xml.replace('</worksheet>', drawingLink + '</worksheet>');
        zip.file(name, xml);
        const sheetFile = name.split('/').pop();
        const relationshipsName = `xl/worksheets/_rels/${sheetFile}.rels`;
        let relationships = zip.file(relationshipsName) ? await zip.file(relationshipsName).async('string') : `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${relationshipNamespace}"></Relationships>`;
        relationships = relationships.replace(/<Relationships\b([^>]*)\/>/, '<Relationships$1></Relationships>');
        relationships = relationships.replace(/<Relationship\b[^>]*Id="rIdObserverLetterhead"[^>]*\/>/g, '');
        relationships = relationships.replace('</Relationships>', `<Relationship Id="rIdObserverLetterhead" Type="${officeRelationships}/vmlDrawing" Target="../drawings/${drawingName}"/></Relationships>`);
        zip.file(relationshipsName, relationships);
        zip.file(`xl/drawings/${drawingName}`, drawingXml(width, headerHeight, footerHeight));
        zip.file(`xl/drawings/_rels/${drawingName}.rels`, `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${relationshipNamespace}"><Relationship Id="rIdHeader" Type="${officeRelationships}/image" Target="../media/observer-letterhead-header.png"/><Relationship Id="rIdFooter" Type="${officeRelationships}/image" Target="../media/observer-letterhead-footer.png"/></Relationships>`);
    }
    let types = await zip.file('[Content_Types].xml').async('string');
    if (!/Extension="vml"/.test(types)) types = types.replace('</Types>', '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/></Types>');
    if (!/Extension="png"/.test(types)) types = types.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>');
    zip.file('[Content_Types].xml', types);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

module.exports = { brandExcelBuffer };
