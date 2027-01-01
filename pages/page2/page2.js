function newTKN() {
    const newToken = (prompt("New pat_token") || "").trim();
    if (newToken) localStorage.mangalist_token = newToken;
    return newToken;
}

async function page2() {
    const repoUrl = "https://api.github.com/repos/eXeCutieTTV/mangalist/contents";
    const folder = "generated";
    const referencePath = "dynamic_data_reference.json"; // holds the path of the newest save
    const token = localStorage.getItem("mangalist_token")
        ? localStorage.getItem("mangalist_token").trim()
        : newTKN();
    const pageWrapper = document.getElementById("gallery-wrapper");

    const entryMap = await (await fetch("raw_data.json")).json();

    // if any image fails to load, show the placeholder instead
    document.addEventListener("error", event => {
        const img = event.target;
        if (img.tagName !== "IMG" || img.dataset.fallback) return;

        img.dataset.fallback = "true";
        img.src = "images/no_image_available.png";
    }, true);

    //vv GitHub
    // every call to GitHub goes through this
    async function github(path, options = {}) {
        const response = await fetch(`${repoUrl}/${path}`, {
            ...options,
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}`, ...options.headers }
        });
        if (!response.ok) {
            throw new Error(`GitHub failed on ${path}: ${response.status}`);
        }
        return response.json();
    }

    // returns the file's contents, instead of info about the file
    function readFromGitHub(path) {
        return github(path, { headers: { Accept: "application/vnd.github.raw+json" } });
    }

    // creates a file, or overwrites it if you give its "sha"
    function writeToGitHub(path, data, sha) {
        const bytes = new TextEncoder().encode(JSON.stringify(data, null, 2));
        const content = btoa(String.fromCharCode(...bytes));

        return github(path, {
            method: "PUT",
            body: JSON.stringify({ message: `Update ${path}`, content, sha })
        });
    }
    //^^ GitHub

    //vv loading and saving
    // read: a function that takes a path and returns the parsed JSON
    async function loadNewestSave(read) {
        const [newestPath] = await read(referencePath);
        const data = await read(newestPath);
        console.log("Loaded save:", newestPath, data);
        return data;
    }

    async function readFromSite(path) {
        const response = await fetch(path, { cache: "no-store" });
        if (!response.ok) {
            throw new Error(`Could not load ${path}: ${response.status}`);
        }
        return response.json();
    }

    async function loadOwnMap() {
        if (token) {
            try {
                return await loadNewestSave(readFromGitHub);
            } catch (error) {
                console.warn(error);
                alert("GitHub load failed. Using the site's copy; data may be out of date.");
            }
        } else {
            alert("No PAT token found. Using the site's copy; data may be out of date.");
        }

        try {
            return await loadNewestSave(readFromSite);
        } catch (error) {
            console.warn(error);
            alert("Could not load any save. Marking everything as not owned.");
            return {};
        }
    }

    // makes sure every volume in raw_data.json has a true/false value
    function buildOwnMap(savedMap) {
        const ownMap = {};
        for (const { title, volumes } of Object.values(entryMap)) {
            ownMap[title] = {};
            for (const volNum of Object.keys(volumes)) {
                ownMap[title][volNum] = savedMap[title]?.[volNum] === true;
            }
        }
        return ownMap;
    }

    async function saveOwnMap() {
        if (!token) {
            alert("No PAT found in localStorage, so updates are disabled.");
            return;
        }
        const newPath = `${folder}/generated_${Date.now()}.json`;

        try {
            await writeToGitHub(newPath, ownMap);                   // 1. create the new save
            const { sha } = await github(referencePath);            // 2. get the reference file's sha
            await writeToGitHub(referencePath, [newPath], sha);     // 3. point it at the new save
            alert(`Saved ${newPath} to GitHub`);
        } catch (error) {
            alert(error.message);
        }
    }

    const ownMap = buildOwnMap(await loadOwnMap());
    document.getElementById("update_list-btn").addEventListener("click", saveOwnMap);
    //^^ loading and saving

    //vv popup with volume info
    const modal = document.createElement("div");
    modal.id = "modal";
    modal.style.cssText = `display: none; position: fixed; z-index: 1000; inset: 0;
        background: var(--bg6); justify-content: center; align-items: center;`;
    modal.innerHTML = `
        <div style="position: relative; background: var(--bg1); padding: 20px; width: 90%;
                    max-width: 600px; max-height: 80%; overflow-y: auto; border-radius: 10px;">
            <span id="modal-close" style="position: absolute; right: 15px; top: 10px;
                                          font-size: 28px; cursor: pointer;">&times;</span>
            <div id="modal-body"></div>
        </div>`;
    document.body.appendChild(modal);

    const modalBody = modal.querySelector("#modal-body");

    // close on the X, or on the dark area outside the box
    modal.addEventListener("click", event => {
        if (event.target === modal || event.target.id === "modal-close") {
            modal.style.display = "none";
        }
    });

    function openModal(title, volNum, volData) {
        // Set removes the duplicate when both titles are the same
        const volumeTitles = [...new Set(volData.title)]
            .filter(Boolean)
            .map(text => `<h3 style="margin: 0;">${text}</h3>`)
            .join("");

        const chapters = Object.entries(volData.chapters)
            .map(([chapNum, [en, jp]]) => `<li>Chapter ${chapNum}: ${en === jp ? en : `${en} / ${jp}`}</li>`)
            .join("");

        const info = (label, value) => `<p style="margin: 4px 0;"><strong>${label}:</strong> ${value}</p>`;

        modalBody.innerHTML = `
            <h1 style="margin: 0;">${title}</h1>
            <h2 style="margin: 10px 0;">Volume ${volNum}</h2>
            <div style="margin-bottom: 15px;">${volumeTitles}</div>

            <div id="modal-json" style="position: absolute;right: 50px;top: 16px;cursor: pointer;border: solid 1px black;border-radius: 5px;padding: 2px;background: var(--bg14);">JSON</div>
            
            <div style="display: flex; margin-bottom: 15px;">
                <div>
                    <img src="${volData.img}" alt="Volume ${volNum} cover"
                         style="height: 300px; display: block; border-radius: 5px; cursor: zoom-in;"
                         onclick="this.nextElementSibling.showModal()">
                    <dialog class="cover-popup"
                            onclick="if (event.target === this) this.close()"
                            onclose="this.firstElementChild.classList.remove('zoomed')">
                        <img src="${volData.img}" alt="Volume ${volNum} cover, enlarged"
                             onclick="this.classList.toggle('zoomed')">
                    </dialog>
                </div>
                <ul style="margin: 0; max-height: 300px; overflow-y: auto; scrollbar-width: none;">${chapters}</ul>
            </div>

            ${info("Released", volData.date_release[1])}
            ${info("Price", volData.price[0] + " dkk")}
            ${info("Pages", volData.pages[0])}
            ${info("ISBN", volData.ISBN[0])}
        `;
        modal.querySelector("#modal-json").onclick = () => {
            const jsonWindow = window.open("", "_blank", "width=600,height=700");
            if (!jsonWindow) return alert("The browser blocked the new window.");

            const pre = jsonWindow.document.createElement("pre");
            pre.textContent = JSON.stringify(volData, null, 2);
            pre.style.whiteSpace = "pre-wrap";

            jsonWindow.document.title = `${title} - Volume ${volNum}`;
            jsonWindow.document.body.appendChild(pre);
        };
        modal.style.display = "flex";
    }
    //^^ popup with volume info

    //vv gallery
    // one volume: the cover plus the clickable "owned" label under it
    function createVolume(title, volNum, volData) {
        const tile = document.createElement("div");
        tile.style.textAlign = "center";

        const img = document.createElement("img");
        img.loading = "lazy"; // the browser only loads it when it gets close to the screen
        img.src = volData.img;
        img.alt = `Volume ${volNum} cover`;
        img.style.cssText = "width: 120px; height: 189px; border-radius: 5px; cursor: pointer; transition: transform 0.2s;";
        img.addEventListener("mouseenter", () => img.style.transform = "scale(1.05)");
        img.addEventListener("mouseleave", () => img.style.transform = "scale(1)");
        img.addEventListener("click", () => openModal(title, volNum, volData));

        const footer = document.createElement("div");
        footer.textContent = volNum.toLowerCase().includes("one-shot") ? volNum : `Volume ${volNum}`;
        footer.classList.add("page2-modal-footer");

        function showOwned() {
            footer.classList.toggle("volume-owned", ownMap[title][volNum]);
            footer.classList.toggle("volume-not-owned", !ownMap[title][volNum]);
        }
        showOwned();
        footer.addEventListener("click", () => {
            ownMap[title][volNum] = !ownMap[title][volNum];
            showOwned();
        });

        tile.append(img, footer);
        return tile;
    }

    // one series: header, filter menu and a row of volumes
    function createSeries({ title, author, volumes }) {
        const series = document.createElement("div");
        series.classList.add("page2-series-wrapper");
        series.style.marginBottom = "30px";
        series.dataset.title = title;
        series.dataset.author = author;
        series.dataset.volumes = Object.keys(volumes).length;

        series.innerHTML = `
            <div class="page2-series-header-wrap">
                <h2 class="page2-series-header" style="display: inline-block; cursor: pointer; margin: 5px 0;">
                    ${title} - ${author}
                </h2>
                <div class="page2-filter-menu">
                    <div class="page2-filter-menu-item" data-filter="0">Show all</div>
                    <div class="page2-filter-menu-item" data-filter="1">Show unowned</div>
                    <div class="page2-filter-menu-item" data-filter="2">Show owned</div>
                </div>
            </div>
            <div class="page2-series-gallery"
                 style="display: flex; gap: 10px; overflow-x: auto; padding: 10px; margin-bottom: 20px;">
            </div>
        `;

        const headerWrap = series.querySelector(".page2-series-header-wrap");
        const header = series.querySelector(".page2-series-header");
        const menu = series.querySelector(".page2-filter-menu");
        const gallery = series.querySelector(".page2-series-gallery");

        for (const [volNum, volData] of Object.entries(volumes)) {
            gallery.appendChild(createVolume(title, volNum, volData));
        }

        // 0 = all, 1 = unowned, 2 = owned
        let currentFilter = 0;
        function setFilter(filter) {
            currentFilter = filter;
            for (const tile of gallery.children) {
                const owned = tile.lastElementChild.classList.contains("volume-owned");
                tile.hidden = (filter === 1 && owned) || (filter === 2 && !owned);
            }
        }

        // clicking the header cycles through the filters
        header.addEventListener("click", () => setFilter((currentFilter + 1) % 3));

        // tooltip: (total/owned/unowned) + price of the missing volumes
        header.addEventListener("mouseenter", () => {
            const total = Object.keys(volumes).length;
            let owned = 0;
            let cost = 0;

            for (const [volNum, volData] of Object.entries(volumes)) {
                if (ownMap[title][volNum]) {
                    owned++;
                } else {
                    // price[0] is DKK; this picks out the number
                    const number = String(volData.price?.[0]).match(/\d+([.,]\d+)?/);
                    if (number) cost += Number(number[0].replace(",", "."));
                }
            }

            header.title = `(${total}/${owned}/${total - owned}) - ${cost.toFixed(2)} DKK`;
        });

        // hovering for 1 second opens the menu
        let hoverTimer;
        headerWrap.addEventListener("mouseenter", () => {
            hoverTimer = setTimeout(() => menu.classList.add("open"), 1000);
        });
        headerWrap.addEventListener("mouseleave", () => {
            clearTimeout(hoverTimer);
            menu.classList.remove("open");
        });
        menu.addEventListener("click", event => {
            const item = event.target.closest(".page2-filter-menu-item");
            if (!item) return;
            setFilter(Number(item.dataset.filter));
            menu.classList.remove("open");
        });

        return series;
    }

    for (const entry of Object.values(entryMap)) {
        pageWrapper.appendChild(createSeries(entry));
    }
    //^^ gallery

    //vv top bar
    function bindHoverDropdown(trigger, menu) {
        let closeTimer;
        function open() {
            clearTimeout(closeTimer);
            menu.style.display = "block";
        }
        function closeSoon() {
            clearTimeout(closeTimer);
            closeTimer = setTimeout(() => menu.style.display = "none", 120);
        }
        for (const element of [trigger, menu]) {
            element.addEventListener("mouseenter", open);
            element.addEventListener("mouseleave", closeSoon);
        }
    }

    bindHoverDropdown(
        document.getElementById("filter_galleries"),
        document.getElementById("filter_dropdown")
    );
    const help = document.getElementsByClassName("topbar-entry")[2]; // "On using the site"
    bindHoverDropdown(help, help.querySelector("div"));

    // sorting: each click flips the direction
    const ascending = { title: true, author: false, volumes: true }; // direction of the next click
    function sortSeries(key) {
        const sorted = [...pageWrapper.children].sort((a, b) =>
            a.dataset[key].localeCompare(b.dataset[key], undefined, { numeric: true }));
        if (!ascending[key]) sorted.reverse();
        ascending[key] = !ascending[key];
        pageWrapper.append(...sorted);
    }

    const [searchEntry, titleButton, authorButton, volumesButton] =
        document.getElementsByClassName("filter_entry");
    titleButton.addEventListener("click", () => sortSeries("title"));
    authorButton.addEventListener("click", () => sortSeries("author"));
    volumesButton.addEventListener("click", () => sortSeries("volumes"));

    // search by title or author
    const searchBox = searchEntry.children[0];
    searchBox.addEventListener("input", () => {
        const text = searchBox.value.toLowerCase();
        for (const series of pageWrapper.children) {
            const matches = series.querySelector("h2").textContent.toLowerCase().includes(text);
            series.style.display = matches ? "block" : "none";
        }
    });
    //^^ top bar
}
// ensure JSON is always formatted with [EN,JP] - not [JP,EN].
// fix hxh^^

// manual function to sort the static data by author
function sortByAuthor(data) {
    return Object.fromEntries(
        Object.entries(data).sort(([, a], [, b]) => a.author.localeCompare(b.author))
    );
}