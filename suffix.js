

function insertTree(word, id){
    //for (let sc=0; sc<word.length; sc++){ //startcounter
        sc = 0;
        let currentNode = tree;
        for (let cc=sc; cc<word.length; cc++){ //charCounter
            let c = word[cc];
            if (c in currentNode){
                if (cc == word.length-1){
                    if ("_ids" in currentNode[c]){
                        currentNode[c]._ids.push(id);
                    }
                    else{
                        currentNode[c]._ids = [id];
                        //currentNode[c] = {_ids: [id]};
                    }
                    
                }
            }
            else{ 
                if (cc == word.length-1){
                    currentNode[c] = {_ids: [id]};
                }
                else{
                    currentNode[c] = {};
                }
            }
            currentNode = currentNode[c];
        }
    //}
}

function searchTree_(pattern){
    let success = true;
    currentNode = tree;

    le = pattern.length;
    if (le < 1){
        return "";
    }

    for (let i=0; i<le; i++){
        c = pattern[i];
        //console.log(c);
        if (c in currentNode){
            //console.log(JSON.stringify(currentNode[c]));
            currentNode = currentNode[c];
        }
        else{
            success = false
            break;
        }
    }

    if (success){
        return currentNode._ids;
    }
    else{
        return "";
    }
}

function dfs(node, n){
    var ids = [];
    if ("_ids" in node){
        ids = ids.concat(node._ids);

        container = document.getElementById("results");
        for (let station of node._ids){
            var option = document.createElement("option");
            option.setAttribute("class", "result");
            option.setAttribute("value", stopplaces[station].evaNumber);
            option.setAttribute("stationName", stopplaces[station].name);
            option.setAttribute("onclick", "document.getElementById('stationName').value='" + stopplaces[station].name + "'");
            //button.setAttribute("onclick", "document.getElementById('myForm').submit();");
            option.innerHTML = stopplaces[station].name + " " + stopplaces[station].evaNumber;
            //option.innerHTML = station;
            container.appendChild(option);
        }

        if (ids.length > n){
            return ids;
        }
        
    }
    
    for (c in node){
        if (c !== "_ids"){
            //console.log(c);
            newIds = dfs(node[c], n);
            ids = ids.concat(newIds);
            container = document.getElementById("results");
            /*for (let station of newIds){
                var option = document.createElement("option");
                option.setAttribute("class", "result");
                //option.setAttribute("value", stopplaces[station].evaNumber);
                option.innerHTML = stopplaces[station].name + " " + stopplaces[station].evaNumber;
                //option.innerHTML = station;
                container.appendChild(option);
            }*/
            if (ids.length > n){
                return;
            }
            
        }
    }
    return ids;
}

function searchTree(pattern, n){
    let success = true;
    currentNode = tree;

    le = pattern.length;
    if (le < 1){
        return "";
    }

    ids = [];

    for (let i=0; i<le; i++){
        c = pattern[i];
        //console.log(c);
        if (c in currentNode){
            //console.log(JSON.stringify(currentNode[c]));
            currentNode = currentNode[c];
        }
        else{
            success = false
            break;
        }
    }


    if (success){
        return dfs(currentNode, n);
        //return currentNode._ids;
    }
    else{
        return "";
    }
}


/*var words = ["boden", "baden", "bart"];

function buildTree(){
    for (let wc=0; wc<words.length; wc++){ //wordcount
        let word = words[wc];

        insertTree(word, wc);
    }
}

buildTree();
console.log(tree);
let res = searchTree("ba");
console.log(res);

42;*/