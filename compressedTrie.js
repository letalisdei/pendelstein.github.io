// for cooler/more complete example check minecraft_autocomplete
class TrieNode {

    constructor(prefix = '') {
        this.prefix = prefix;
        //this.isEndOfWord = false;
        this.id = [];
        this.children = {};
    }

}

class CompressedTrie {
    constructor() {
        this.root = new TrieNode();
        this.totalNodeCount = 1;
    }

    insertFull(word, id){
        trie.insert(word, id);
        /*for (let s=0; s<word.length-2; s++){
            trie.insert(word.slice(s), id);
        }*/
    }

    insert(word, id) {
        let node = this.root;
        let i = 0;

        while (i < word.length) {

            const key = word[i];
            const childExists = key in node.children;

            if (!childExists) {
                const newNode = new TrieNode(word.slice(i));
                //newNode.isEndOfWord = true;
                newNode.id.push(id);
                this.totalNodeCount++;
                node.children[key] = newNode;
                break;
            }

            node = node.children[key];
            const prefixLen = this.commonPrefixLength(word.slice(i), node.prefix);
  
            i += prefixLen;
            // - prefixLen = 0 is impossible, because there's at least the first character in common!
            // - if prefixLen == node.prefix.length, doing i+= prefixLen will break out of the loop
            // - otherwise if 0 < prefixLen < child.prefix.length
            //   need to modify the current child to only contain the common prefix
            //   need to create 2 children
            //   one that replace this child! and one for the word we are adding
            if (prefixLen < node.prefix.length) {
                const newChild = new TrieNode(node.prefix.slice(prefixLen));
                this.totalNodeCount++;
                //newChild.isEndOfWord = node.isEndOfWord;
                newChild.children = node.children;
                newChild.id = node.id.slice(); // create copy
                node.prefix = node.prefix.slice(0, prefixLen);
                node.children = { [newChild.prefix[0]]: newChild };
                //node.isEndOfWord = i == word.length;
            }
            node.id.push(id);

        }
    }

    // exact search
    search(word) {
        let node = this.root;
        let i = 0;
        while (i < word.length) {
            const key = word[i];
            if (!(key in node.children)) {
                return [];
            }

            node = node.children[key];

            let prefixLen = this.commonPrefixLength(word.slice(i), node.prefix);
            //if (prefixLen > 0){
            //    return node.id;
            //}
            if (prefixLen == word.length-i){
                return node.id;
            }
            //if (prefixLen !== node.prefix.length) {
            //    return false;
            //}

            i += prefixLen;

            if (i === word.length) {
                return node.id;
            }
        }
        return [];
    }

    commonPrefixLength(a, b) {
        let len = 0;
        while (len < a.length && len < b.length && a[len] === b[len]) {
            len++;
        }
        return len;
    }


}
/*
//var words = ["boden", "baden", "dental", "bart"];
var words = [{"evaNumber":"8000001","name":"Aachen Hbf"},
             {"evaNumber":"585744","name":"Hauptbahnhof Bus, Aachen"},
             {"evaNumber":"267128","name":"Kapitelstraße, Aachen"},
             {"evaNumber":"267129","name":"Burtscheid Hauptstraße, Aachen"},
             {"evaNumber":"585745","name":"Normaluhr, Aachen"},
             {"evaNumber":"267398","name":"Wallstraße, Aachen"},
             {"evaNumber":"585746","name":"Rosenquelle, Aachen"},
             {"evaNumber":"267399","name":"Theater, Aachen"},
             {"evaNumber":"585743","name":"Misereor, Aachen"},
             {"evaNumber":"267075","name":"Augustastraße Suermondt-Ludwig-Museum, Aachen"},
             {"evaNumber":"585747","name":"Gillesbachtal, Aachen"},
             {"evaNumber":"585742","name":"Alter Posthof, Aachen"},
             {"evaNumber":"585748","name":"Marienhospital, Aachen"},
             {"evaNumber":"267454","name":"Schloßstraße, Aachen"},
             {"evaNumber":"267281","name":"Reumontstraße, Aachen"},
             {"evaNumber":"267130","name":"Burtscheid Sebastianstraße, Aachen"},
             {"evaNumber":"585741","name":"Elisenbrunnen, Aachen"},
             {"evaNumber":"585749","name":"Burtscheid, Aachen"},
             {"evaNumber":"267655","name":"Habsburgerallee, Aachen"},
             {"evaNumber":"267515","name":"Willy-Brandt-Platz, Aachen"},
             {"evaNumber":"585710","name":"Kaiserplatz, Aachen"},
             {"evaNumber":"267447","name":"Wilhelm-Pitz-Weg, Aachen"},
             {"evaNumber":"267118","name":"Annastraße Hans-Stercken-Platz, Aachen"},
             {"evaNumber":"585708","name":"Bushof, Aachen"},
             {"evaNumber":"267124","name":"Luisenhospital, Aachen"},
             {"evaNumber":"585750","name":"Heißberg, Aachen"},
             {"evaNumber":"585711","name":"Scheibenstraße, Aachen"},
             {"evaNumber":"267282","name":"Schillerstraße, Aachen"},
             {"evaNumber":"267508","name":"Judengasse/Markt, Aachen"},
             {"evaNumber":"267509","name":"Paulusstraße, Aachen"},
             {"evaNumber":"585709","name":"Hansemannplatz, Aachen"},
             {"evaNumber":"267117","name":"Karlsgraben, Aachen"},
             {"evaNumber":"267613","name":"Barbarossaplatz, Aachen"},
             {"evaNumber":"267453","name":"Viktoriaallee, Aachen"},
             {"evaNumber":"267332","name":"Jakobsplatz, Aachen"},
             {"evaNumber":"267131","name":"Ronheider Weg, Aachen"},
             {"evaNumber":"267452","name":"Frankenberg, Aachen"},
             {"evaNumber":"267123","name":"Schanz Jakobstraße, Aachen"},
             {"evaNumber":"267032","name":"Rathenauallee, Aachen"},
             {"evaNumber":"267186","name":"Minoritenstraße, Aachen"},
             {"evaNumber":"8070704","name":"Aachen Schanz"},
             {"evaNumber":"267348","name":"Schanz Vaalser Straße, Aachen"},
             {"evaNumber":"268690","name":"Kármán-Auditorium RWTH, Aachen"},
             {"evaNumber":"585712","name":"Josefskirche Justizzentrum, Aachen"},
             {"evaNumber":"267031","name":"Forster Weg, Aachen"},
             {"evaNumber":"267446","name":"Juttastraße, Aachen"},
             {"evaNumber":"267333","name":"Jüdischer Friedhof, Aachen"},
             {"evaNumber":"585751","name":"Bayernallee, Aachen"},
             {"evaNumber":"267121","name":"Königstraße, Aachen"},
             {"evaNumber":"267283","name":"Goethestraße Hangeweiher, Aachen"},
             {"evaNumber":"638688","name":"Ginsterweg, Laatzen"},
             {"evaNumber":"636546","name":"Salzwiese, Hildesheim"},
             {"evaNumber":"887020","name":"Konrad-Adenauer-Ring, Goslar"},
             {"evaNumber":"635418","name":"Thornburyplatz, Bockenem"},
             {"evaNumber":"636713","name":"Milchstraße, Isernhagen"},
             {"evaNumber":"638559","name":"Spannhagengarten, Hannover"},
             {"evaNumber":"964202","name":"Bühne Gehöfte, Kalbe Milde"},
             {"evaNumber":"636575","name":"Theodor-Bötel-Weg, Hildesheim"},
             {"evaNumber":"701693","name":"Hornsmühlen, Seedorf b Bad Segeberg"},
             {"evaNumber":"702765","name":"Spannhorn, Kalübbe"},
             {"evaNumber":"701697","name":"Schlamersdorf Schule, Seedorf b Bad Segeberg"},
             {"evaNumber":"703229","name":"Bundhorst Gut, Stolpe b Neumünster"}];

const trie = new CompressedTrie();

for (let wc=0; wc<words.length; wc++){ //wordcount
    let word = words[wc];
    nameparts = word.name.replace(/[{()}]/g, '');
    nameparts = nameparts.replace(/[\[\]']+/g, '');
    nameparts = nameparts.split(/[\s,]+/);
    console.log("Station " + wc + " :" + word.name);
    for (let namepart of nameparts){
        console.log("insert ", namepart);
        trie.insertFull(namepart.toLowerCase(), wc);
    }
}


var patterns = ["od", "spannh", "spannha"];
for (let p=0; p<patterns.length; p++){
    console.log(patterns[p] + ": ");
    let ids = trie.search(patterns[p]);
    for (let i=0; i<ids.length; i++){
        console.log(words[ids[i]]);
    }
}
*/