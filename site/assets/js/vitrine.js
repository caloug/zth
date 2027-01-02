// vitrine.js — page « Vitrine 3D » : un modèle par brawler, à tourner du doigt.
// Les modèles sont mis en ligne par des fans sur Sketchfab et restent chez eux : la page affiche leur lecteur officiel, rien n'est copié ici.
// Ajouter un modèle : une ligne « nom affiché|identifiant Sketchfab|auteur », avec « |~ » à la fin si le modèle bouge. Le premier de la liste s'ouvre d'office.
(function (root, make) { const K = make(); if (typeof module === 'object' && module.exports) module.exports = K; else root.ZVitrine = K; })(typeof self !== 'undefined' ? self : this, () => {
  const RAW = {
    'SHELLY': ['Classique|3e697ade285f4fa6985d4354fde96f90|3dbyrenato|~', 'Danse|66ea68a1d6d642119299c2dd4fe3afbd|3dbyrenato|~', 'Autre modèle|1f6dc51bbe4f4eea9e0c582cce2a0ac1|Brawl2023.', 'Squad Busters|efc9b5a87db345aea2a6b6c633c3abd3|pyeerz', 'Princesse|c36034f62abd451aaea5a13615df9ab4|Fazebader231', 'Star Shelly|1c5cc631b495480a84434610c42b9680|RacerGG210'],
    'NITA': ['Classique|aede383560d14ec48b519a0d37c10d9f|3dbyrenato|~', 'Danse|28a17a30a2ff48e3ad9e5134a3ed8726|3dbyrenato|~', 'Ancienne|ba7731da44ee43b6aba1c6f9da0e1ab0|3dbyrenato|~', 'Koala|aa5eb7f2bdad4d84853aa0d1995c2c1d|3dbyrenato|~', 'Runner|e619fee0b9824094be206842507a2643|Jogan123'],
    'COLT': ['Classique|f9f92579c1b9465892b72048ee4cf6fe|3dbyrenato|~', 'Hip-hop|11fcbefb718f40b289fd2f18809fad40|3dbyrenato|~', 'Rockstar|9d5d2967385c4133baba41e604cf6adc|pyeerz', 'Woody|3d6ef13f47a0432eae421c20a7ef46c2|pyeerz'],
    'BULL': ['Classique|3fdfb07c92064e2f8ac32efba19581b9|ym_3dd211', 'Hopper|f79ee19fc25c430ba469af35c8d1d502|Denis-Giliazetdin'],
    'BROCK': ['Classique|ae36a4a4afa449e282acb4b4d6ae2441|3dbyrenato', 'Zeus, victoire|88505250e75d428fbc4212db7b74325a|mouradouchen11|~', 'Danse|ee63c529882749e8b01ca8506d36a0b7|3dbyrenato|~', 'Super Ranger|3c9c2646cee946cf8c012ddcc4949cc9|nomnivore', 'Zeus|1d3efb88400445c89eb1671f9390f348|shertiku', 'Hot Rod|bbb29eb65e6047a18bc64278b725d408|3dbyrenato'],
    'RICO': ['Classique|40a92f315bf640f39456a324d4547275|mouradouchen11', 'Sovereign|1962b4e96e7f4e6b856abacdb0723379|nomnivore', 'Heartbroken|cea8d51b7fe04a4abb3efe3aa2a1d2f5|pyeerz', 'Redjacket|d3039865be21470eb75e33611c3d6f1a|Jogan123'],
    'SPIKE': ['Classique|8b749c329a614324b33e33972b8b7369|3dbyrenato|~', 'Autre modèle|8fa2ae5a36b5400f9dd66200c7d55107|shertiku', 'Carreta|98a10199662741dc8fd744ef98bd1ef0|pyeerz', 'Astronaute|1ab806dabf884dd6b07a997383902408|mouradouchen11'],
    'BARLEY': ['Classique|9499e87f56434bdd9e48e68b6833cfa7|soyulkim1220', 'Eldritch|787a041655084490bfc1b30eadc96796|pyeerz', 'Wizard|b5e142ee701b4d7ea0cc43bf7a73b874|leftymasktoybonnie'],
    'JESSIE': ['Classique|34daa94bebae47d28549e6fe26ea7fde|ricardoatorres2016', 'Mecha|b6405ee4bb8c4abeb9a7a72ea731f86b|pyeerz', 'Jessie Jessie|0825ab30d9934b6299b20fd395964d4c|pyeerz'],
    'DYNAMIKE': ['Classique|6da787d0687a4b1288e9569c5f9c21cb|nopes1459', 'Tengu|f733925623e1481c802c0d6c6eac8453|shertiku', 'Romantique|71fc4166e0a4486fbb428d5173be1b0f|Jogan123'],
    'ELPRIMO': ['Classique|d57f5ca810764750a103808cbe133303|3dbyrenato|~', 'Danse|c5fd6c74616f4edcaf1a48d5071bf8d1|3dbyrenato|~', 'Danse du poulet|89e1c02f017243fea4d8b082250c57ab|3dbyrenato|~', 'El Grillo|e7d506c5089d4f3f8acc91e9a888ab47|pyeerz', 'Moonwalk|341c0356f53149fea74f68dce3c8c7d9|3dbyrenato|~'],
    'MORTIS': ['Classique|36d8b7ec52c444cbb70a54dafc5a3fe6|3dbyrenato|~', 'Tron|536f710b02dd42a08bbbc156f164e270|mouradouchen11'],
    'CROW': ['Classique|096addc56b1e43cd928553fa517e5500|ym_3dd211', 'Lantern, victoire|f617d9855752421f9375bcc99ec348f8|ym_3dd211|~', 'Moon Guardian|6e15e19506cf462db5c0a703f44bcf6d|pyeerz', 'Plague Doctor|219d93d3817e4ea99ca7f2422d921bd2|pyeerz', 'Maverick|fb089c3c8e2c4a41b7162496cb3e3e01|Jogan123'],
    'POCO': ['Classique|c4e71576fc764a8da7616a006dd1ce92|Urielsito', 'DJ, défaite|81ca0847f20040849e86093c84144085|ym_3dd211|~', 'DJ|ac1c7ecdac2147498d88b861ba0d19a4|pyeerz', 'CCTV|fa04adb2f5424a49966cd6edc19e4453|maclunamtz'],
    'BO': ['Classique|de73a54e69314b23b36a529b1ef807d5|3dbyrenato'],
    'PIPER': ['Classique|42b62b6bc1fa4f2daecdc85cb60ffb5a|3dbyrenato|~', 'En vol|a2cfa082ded64c689d64864a44296e31|ym_3dd211|~', 'Monster, victoire|5a31f1a2aacf4c26b2869202438ace9f|ym_3dd211|~', 'Autre modèle|5a6e711bb7fb424eb0dcac1e06f81dbc|ym_3dd211', 'Mecha|bde5306d3723405a9c84ac247de85a49|pyeerz', 'Cupid|ac0cd13fd3fb487b95665880b004069f|pyeerz', 'Lunar|458465250c1a46c4878546310e901202|shertiku'],
    'PAM': ['Classique|8dd8e2d4ea7c43808c10c52c3ca4639c|ym_3dd211', 'Putrid|da4dab9ce8064e369b01c89bb83a9026|Jogan123', 'Egg|a62e00a1a7eb4d8cbda2f49828138149|Vanya99K'],
    'TARA': ['Classique|0fb4ac1f01f74a3ca1b15744d2a24c5b|ym_3dd211', 'Shukuteki|527e513600ef4bdfb7b4235a783a8dd5|Jogan123', 'Tech|56551b796d67486c99e64b595a4dab13|Nuray_Bs_Rbx675'],
    'DARRYL': ['Classique|4a2dd916c5224a0cbbb8a6d650adf15f|erikalopestav', 'Dumpling|b01733b0d2e140f9b61324814e4f7e4f|nomnivore'],
    'PENNY': ['Classique|088b56d90ae7484fab99609c69b8d031|pyeerz', 'Archer Queen|2a166da55f9e46e5be90c3a6ec09516b|pyeerz', 'Truant|28947688751141288914479d99e0744b|pyeerz'],
    'FRANK': ['Classique|80475874640e4457886f0603890ef5a5|Feee_Feeeee', 'DJ|b0c5dfd4f9db4db19032856670098809|shertiku'],
    'GENE': ['Classique|1ff70301a1b74a589d8e9d576003a26b|ym_3dd211'],
    'TICK': ['Classique|837e9d3660a2483bafedba5265fe816a|Jogan123', 'Soup, défaite|1373c677ff8845d6865808e65f951d61|ym_3dd211|~'],
    'LEON': ['Classique|42cefa6fdfc340399f48ececc86d35b0|erikalopestav', 'Wolf|71a7d5533a55431db7a1f5105a9a61fb|pyeerz', 'White Wolf|89988c9ebb7d431e9c4fc21afd3ae1a6|Nuray_Bs_Rbx675'],
    'ROSA': ['Classique|60e9563f36c342bb93b9f9c62573bfb5|3dbyrenato', 'Coco|d5286ddc0e9a4e8fac209ad4ecd8b0c9|Jogan123', 'Sugarplum|82381efc7e3f431eb137861ec6bc8823|Jogan123'],
    'CARL': ['Classique|e328a18cd63747b0bbc4168c354d0188|ym_3dd211', 'Crazy Clown|8d0f0b2c79c344dc99ebb08219454ca7|pyeerz', 'Ramadan|80a7e64808604b22ba3eb3f69d285d45|mouradouchen11'],
    'BIBI': ['Classique|b1974b0b4fc1457cbaa87981d8cdbd89|bs_killer', 'Heroine|dc396b41fd3e4eabbe0cb30dc39c7689|bs_killer|~', 'Bo Peep|e06696a0c96e4016b84754ce4bee19aa|pyeerz'],
    '8BIT': ['Classique|36fb368883714418a211598393ea853b|Lito33', 'Virus, animé|39e85af4292f4e628ac04532ce720434|4135249399|~', 'Virus|21417f082ceb48f5bc9815dfe14b872c|Lito33'],
    'SANDY': ['Classique|c3b77629889148df9e99c35db99a1c31|ym_3dd211', 'Jellyfish|89fc5a24870849bd86edc0412871d215|pyeerz', 'Lantern|cb153db1960c4d50813920b87fd9e516|mouradouchen11'],
    'BEA': ['Classique|ae7e546bf9984f5d98c17e40df7b8e60|3dbyrenato|~', 'Danse|b7911367723142d7bdb44f60367b69c1|3dbyrenato|~', 'Vampire|06a6c3d8f6e146dea978f873bf86ac14|pyeerz'],
    'EMZ': ['Classique|9f321a5f28d04f928eb9f6077000bfdb|ym_3dd211', 'Streetwear|505efb6d18b94ec1b12fffe11eff0201|pyeerz', 'Demon|a3d95c26c33f41a08c8238d45ef1253e|mahmah13'],
    'MRP': ['Workout|331868b1cb544f878bc8cd0f36da5e77|pyeerz'],
    'MAX': ['Classique|f410e037058d4715a35edd9aae9c0efc|3dbyrenato|~', 'Danse|045603e330b74c5180a040df3c95f397|3dbyrenato|~', 'World Championship|78db2a57a539412fabb740847633bdca|pyeerz', 'Hermes|75fc4759b5464145bdf2e19a7898e027|Jogan123'],
    'JACKY': ['Classique|213e57a4775e4da0a8f384002e63dd10|erikalopestav', 'Jet Ski|8246ced8f70e4ab38247819fa9ec5b98|Jogan123'],
    'GALE': ['Classique|7f90a11e1ad544a7a8cbd7adf1bc2980|3dbyrenato', 'Steampunk|d02d4b25b22e402783d488d2f0bde332|pyeerz'],
    'NANI': ['Classique|9e1c142336a74b5b8a9df65052c756d0|ym_3dd211', 'Snow Globe|9fae475832134da58af393e32f1fa1d5|pyeerz'],
    'SPROUT': ['Classique|1b0dcf9bd0164a50be001d18c91cbbf8|RendiLa', 'Aquamarine|8b149c94a4bf43f2901be8f59cd8138e|pyeerz', 'Tanuki|15345b72db4545d59c40a57dc93c866b|Jogan123'],
    'SURGE': ['Classique|e063a467c3834c55ae29ccbdf48181b4|shertiku', 'Buzz Lightyear|fe9e910adf844414b30a6245878f806c|pyeerz'],
    'COLETTE': ['Classique|1e0785e195cf43498a092965d47066ba|pyeerz', 'Trixie|c4384d9f00e5457b948ef82223cd9c1a|pyeerz', 'Navigator|306a8aef5087437197a78507e97838bf|pyeerz', 'Tokusatsu|7de7bb81618b480494c5b0956b08196c|pyeerz'],
    'AMBER': ['Classique|a7a79445b0894c558ded09d5e627406f|ym_3dd211', 'Bubble Trouble|3c8347c4f6724430b3231aeac8478ac7|Jogan123', 'De la Vega|68f84509595e436e84188a459e630908|ocervantesc05', 'Fiendish|e8bd51207a53428e969f75d54f07734e|Jogan123'],
    'LOU': ['Classique|3f4495edb07c47a79f5e83bb84f9ca75|erikalopestav', 'Crooner|99674ecb0505451eb003efa43fc96d9c|l3f1l|~'],
    'BYRON': ['Classique|8a652b76abf8468881d78053b52b153b|ym_3dd211', 'Frank|23d054f78aad42a981b4b31f2456448f|pyeerz', 'Wizard|71825007aebc4f49aebd2da11c3c95d5|coobloy'],
    'EDGAR': ['Classique|48ce994728fd41948636dc898d359f96|3dbyrenato|~', 'Marche|be16246f3c0c4d78bef060a250965543|ym_3dd211|~', 'Danse|b73d064766cf47f6a1d3dc2c55d5d28c|3dbyrenato|~', 'Autre modèle|dd0393ffd2db4e95a364b30ded611628|Jogan123', 'Doctor|ddbfd4d43fe44842ac6a9827964d526c|Jogan123', 'Moon Guardian|a93370d626f2474fae0b1f3a28eeec68|ym_3dd211'],
    'RUFFS': ['Classique|710beb92cb6c46d185ba0f7b09c53aec|Jogan123', 'Sous-chef|2fa8b2df49be425c858da61fbd960981|Jogan123'],
    'STU': ['Classique|fc627066a0334a31a8f274091e741140|mouradouchen11', 'Steampunk|8373c81bb35e44929dccb1d68c9c1b1d|pyeerz', 'Wicked|58a7952bf1dc427e93fd8d8ba91b57fb|shertiku'],
    'BELLE': ['Classique|1c23adde05b343d3b95e60e9f77bbb99|ym_3dd211', 'Knight|79580e46b236493c8ee292932ed0f4b9|pyeerz', 'Brawloween|7d5d362c1b8447ffbd28ff35ff6bce6b|Fazebader231'],
    'SQUEAK': ['Classique|4df63a0bc4a146fe89405c62fde3002c|3dbyrenato|~', 'Love Potion|8872914dfe0a47d18fc2a441094b2f2d|pyeerz'],
    'GROM': ['Classique|afdaf0cfcff245bf9ca6319ab9ea0357|Jogan123', 'Frankengrom|857a779b15a4424cb7ff02f310218743|Jogan123', 'Bunny|9738a5290f7d4bfa9c6ab3d968b9da7b|Jogan123'],
    'BUZZ': ['Classique|7256c1f485f441108e62d1e6aab8d8ea|Netuke|~', 'Fenrir|5ab235554cf6481980f5793a009d0ee8|pyeerz', 'Fisherman|1299a265f21646909999c05178d85501|pyeerz'],
    'GRIFF': ['Classique|d677e70331a5493e93deed12ae1c778a|ym_3dd211', 'Intergalactic|78adbf4b5b9848d692cbad0b69bf787d|samir000'],
    'ASH': ['Classique|3aa560d80f6e4be08b1ca15f30267fc2|erikalopestav', 'P.E.K.K.A|cf05e94b3f5e49ff8eb16a11a3dba379|pyeerz', 'Ninja|77c2f7278c314265b41f01b72087ee6d|eladri'],
    'MEG': ['Classique|251ffcc9889843638f0a522dfd672a52|mouradouchen11', 'Megalodon (mecha)|af799792364a49d4b0043ac061f837a3|shertiku'],
    'LOLA': ['Classique|3b0c913f29364784ab8da330b5e836de|ym_3dd211', 'High Flyer|145c07fda75d444a93cddef3df629071|Jogan123', 'Cobra|eff85116fb384f1182ca6f9ff91914da|Jogan123'],
    'FANG': ['Classique|bea612632ee4427bb3d11ebcbeeb1d40|maath99', 'Sporty, défaite|c51648ccfdfb4eea96f3ede9b6753b1f|ym_3dd211|~', 'Hacker|e0b0cb1a30e449e98fb025bcd0c14d4a|pyeerz', 'Kabocha|e33d9c7e318b4b59818f5a878f69d1cd|Jogan123'],
    'EVE': ['Classique|7bc660d33cc042e1a8aa168834b5758a|RendiLa', 'Extraterrestrial|087b2da0984147c086ac49c14fbcfada|Jogan123'],
    'JANET': ['Classique|21e1eee9a908451e92d110ccfd919c56|pyeerz', 'Dark Fairy|0fbef56f63c14248b25b817a1a83e903|pyeerz', 'Valkyrie|69c08cfdbccf4849a640514b3212b4af|pyeerz', 'Popstar|a39886ba184d426980b17ddb55210d0e|pyeerz'],
    'BONNIE': ['Classique|1f73cfb888dd433ca9a6d2503b6a3220|mouradouchen11'],
    'OTIS': ['Classique|b5d371926ed0497797c41c8cabeb9e8a|mouradouchen11', 'Rusty|29da2f28fe9b407fbfa9a2633b65f669|Jogan123'],
    'SAM': ['Classique|c3c70f86e1554cb4be7024d7ac4877d7|shertiku', 'Peaky|b93db55ea9304ce78a32e202564d5195|pyeerz', 'Dark Clown|4897c591cd64457b8f077eee445e6485|Jogan123'],
    'GUS': ['Classique|8c47482ff72d47feb072a1484667d033|pyeerz', 'World Champion|65dc483083fc497baadb3c36a90b9e5a|pyeerz', 'Boy Scout|196479853ffe477483f8a1e33237cab0|pyeerz'],
    'BUSTER': ['Classique|31cf5321772341d9bc7bd4cb1ce332bf|ym_3dd211', 'Time Protector|0d78ba76ca8f4ad1b5baa367b2f576d7|mahmah13'],
    'CHESTER': ['Classique|7d47103e27424eb48e087fd5e79c1c9f|gj5699729', 'Prankster|c523b9b7e2634f01a9edce697037ec30|pyeerz', 'UNO|4c44b52325364580a7147c70aa338895|mahmah13'],
    'GRAY': ['Classique|77f154bcac7c400183827741e807a27a|RenDubs', 'Samurai, victoire|2b561387641b4466bdad0ad43d4a9c84|ym_3dd211|~', 'Detective, au repos|6f09061e004a492b9f9e4ba3cb934e07|ym_3dd211|~', 'Samurai|2471f30182aa4e6abbdf170c41f1acc6|ym_3dd211', 'Detective|98689c28e1ef4cc0b32e439fe0a5f5c4|mouradouchen11'],
    'MANDY': ['Marche|d9ada9018b334a0c9486ef8ceb8b3049|ym_3dd211|~', 'Classique|dabb39cb551a4f3db3b3488973d60040|ym_3dd211', 'Super|82e85b2ae267484f95277013f5ec976d|ym_3dd211|~', 'Carnaval, victoire|67ac85d79e1f49399a743d36c48af08e|ym_3dd211|~', 'Hanbok|fc1326f62b994728af26309d5c2a4f85|nomnivore', 'Mecha|c87360f2c7fd417894efb8dbc4fe8d28|pyeerz', 'Witch|54f96f55279f473b8c7d179d70b59a11|pyeerz'],
    'RT': ['Classique|cc0f4de330734ae09c5e50da4740b5ca|erikalopestav'],
    'WILLOW': ['Lunar Lotus|6b47524c92f243d59b5f163ecb5fe65d|Jogan123', 'Demon|e1f31d19f3b14faa9b5dc23b768871df|pyeerz', 'Scorpion|bde5998a22c14a058f0e57918c34dbd8|KL_bigface'],
    'MAISIE': ['Classique|3c77ccfe6be34a50b7c350225d7e0da3|mouradouchen11'],
    'HANK': ['Classique|46d52d28f14f4a35be4bedb2becc8eec|grandom662', 'Moon Guardian|28c930e4d49246ada4619758a3b06ec2|Jogan123', 'Jam Master|0929650f800940fd9987fefe69157cc9|pyeerz'],
    'CORDELIUS': ['Classique|7fd65a44d43146d9b30c18a95c4b4f19|erikalopestav', 'Sporemind, défaite|08f93124e80a4ae4807b86ca4a35ffab|ym_3dd211|~', 'Toxic|11061c75ed254370b7b3a2a921a0b28a|shertiku'],
    'DOUG': ['Classique|9075b6df01104a37a26c2709e2077190|shertiku', 'Man-O-War|8cd1d52e03c34f8f91b94e6e4898af81|Jogan123'],
    'PEARL': ['Classique|06d48a5591c941f39a873bb95dca8c37|Nuray_Bs_Rbx675', 'Porcelain|f632187250fc4fc9be7d79603b467624|pyeerz'],
    'CHUCK': ['Classique|925438f41ffd47cd8bb62aa04c094603|ym_3dd211', 'Brawloween, victoire|10f9f607c83046fa9c050b5be0b68d10|ym_3dd211|~', 'Electroid|cc05986c3d4248469eb30526e5478420|Jogan123', 'Inferno|15e29ee43d56471e90ec3f60c4dbe8c9|Jogan123'],
    'CHARLIE': ['Classique|c73c336f0cb5461bb6613bded1afd081|mouradouchen11', 'Amazing|8be0d2eb98fe4ad3bf276abc79094e5f|Jogan123', 'Workout|04b73f11c00d4785bd77132e24f6bc30|pyeerz'],
    'MICO': ['Classique|d1aea18466024a9ba0e4ac647ede4601|Jogan123', 'Wukong|96b8dbec4df24a5ba4a612bfb6538f30|Jogan123'],
    'KIT': ['Victoire|d9e8009d43534b268706d1b014c5969c|ym_3dd211|~', 'Classique|03482c6a38854eb29f2a5901852dc819|ym_3dd211', 'Disco|4e8e655bf73f41d98755db3d81617eec|ym_3dd211'],
    'LARRYLAWRIE': ['Larry classique|f6a0f172bebb4c8090c27c370ff0ddc2|AMP3RZXND', 'Glitch (les deux)|2e842c241a134861a9e59628a4a48992|LuizZed36', 'Lamp (les deux)|add612c34fc742d6bb5b224ee005624e|ym_3dd211'],
    'ANGELO': ['Classique|d6758855c15b4fe1a9e82e87812472db|mouradouchen11', 'Brawlentine|018fb7b34cb94907af5231b2070180f8|pyeerz', 'Elf|2b54456189f8409c95540f2e14fc7be7|Jogan123'],
    'MELODIE': ['Classique|700c854b63e446f480866bf430ab210f|mouradouchen11', 'Workout|441955aed982446987380e4b3ea53c58|pyeerz', 'Idol|4a7b0822e1e64609b55ccad6f26c5475|ym_3dd211'],
    'LILY': ['Classique|9e9adfef4d8f4c0298f7bbcbd52ca22d|erikalopestav', 'Strawberry|9080755fd5af4915ab437cd019c4ce81|Jogan123', 'Fantasy|d3aee7b6e4694318be32039f94437491|adamhero30'],
    'DRACO': ['Classique|4cbfb21dd0494e38ac71707bbd3d22f4|pyeerz', 'Nutcracker, victoire|19bc95bff2cf4aed93df22eb246cbd2e|ym_3dd211|~', 'Eddie|b07465f42b484167ac089032dfd8f26c|pyeerz'],
    'CLANCY': ['Classique|66e93d8d5cb048f9994608e16ffd4de7|ym_3dd211', 'High Stakes|2916bd9e6265482d9170c6a251a57859|Jogan123'],
    'BERRY': ['Classique|be48572e650646fdb4596dde396135b8|dademoguy', 'Fighter, victoire|b476f64b1fd44b768c22c00bbde1d31d|ym_3dd211|~', 'Starr Horse|3fa55f40a84e4fc89a1bc73c96e432c4|Jogan123', 'Scoops Ahoy|bdcf08c33e6c49c29619955d84dd27ba|pyeerz', 'Fighter|d9d1e141fd414909a886afb7849dedfc|ym_3dd211'],
    'MOE': ['Classique|684c28a0ea19483d8400c92c8d3b84c7|RendiLa', 'Moon Driller|fb376b138fc145bfa1b7fba58b682b6c|Jogan123', 'Monterey|b9e21e5ccf874c94beeb3b3a317367d5|Jogan123'],
    'KENJI': ['Animé|c87dc4befe67418b82d5edf3c668bdeb|wnnwoo|~', 'Classique|a7f7e62dd7014442b5bf53a9f93a24c5|chabanpapasha', 'Oni|dd6af51a774449859f48004143495fd0|Jogan123'],
    'SHADE': ['Classique|d078d603c57d401c9de78227422fcaa3|Fazebader231', 'Cinema|efefb4ef919a46a3bf9e5b4f51fb40b6|Jogan123', 'Brawlentine|74b172a69ad2431fb1ef8cab0e971d65|pyeerz'],
    'JUJU': ['Classique|eb22af5a3ba040b68e32e9c460e819d9|Nuray_Bs_Rbx675', 'Queen|d6f329f4e88f480cb87f8a449585de55|Jogan123'],
    'MEEPLE': ['Marche|26bbf3f04f85499e90446afb3a1931ff|ym_3dd211|~', 'Classique|bd673ef6a3204755b4b6ede7b30d1527|mahmah13', 'Victoire|a6dde47fc0ea4811817bbf136456432f|ym_3dd211|~', 'Mystic|0191b2bf66dd4cefbd644193dd935c09|Jogan123', 'Strike|56455d2b50a84e29a321c23827b51408|Jogan123'],
    'OLLIE': ['Classique|34eb878fc7334f46ae919caa5574ef40|Roma224', 'Brawl Academy, victoire|c9c2d5a529474836ac569248846db957|ym_3dd211|~', 'Ollie-G|0704426e55be4ce6ab3ddbf04302c367|Jogan123', 'Pharaollie|f272464183954bd780bca4e517ad2937|Jogan123'],
    'LUMI': ['Classique|cedef650f74e45e6b20ea4f0423cd9fe|Jogan123', 'Eleven|cf66265ea35b41a2990abb1744c13075|pyeerz', 'Dark Knight|e28cbfd723d04632ba7929ec650ccf4e|Jogan123', 'Persephone|586ef4d4c0ff4ec197a699e6bd2d6ab8|Jogan123'],
    'FINX': ['Classique|8a72d8c3857c489496f08e83944600bd|Jogan123', 'Jurassic|aed298144d75476a96de6d05747e4dfa|Jogan123'],
    'JAEYONG': ['Classique|6c6bd72eb8f24445a75adb0cb1a89614|Jogan123', "Jammin'|956e5a45af584431bf1869516e253202|Jogan123"],
    'KAZE': ['Classique|58bf147266164d0b8a6dcd8772169805|Jogan123', 'Clockwork (ninja)|5c1e58ae665e4198aadf0ff38670acf1|Jogan123', 'Clockwork (geisha)|e8cc61f3731143e98fb1ca3981c0d89a|Jogan123', 'Fruity|5928db548a83492583bb2d2cf5049eec|Jogan123'],
    'ALLI': ['Classique|9ea33eaf942d4d41b4867e01443c40f1|Jogan123', 'Hunter Gatherer|a7f9d52761ab4b58a95c60ff2fa25317|Jogan123'],
    'TRUNK': ['Classique|5b53125aeef74d4294fc13ba0af1c284|Jogan123', 'Swimming|61c5a369cd1d4d9f8b49706c48cb3ef2|Jogan123'],
    'MINA': ['Classique|6b498e7637d94bbca754d8818ad1b3af|Jogan123', 'Beatchaser|61c86d9b7d1a426f8921e87711647045|pyeerz'],
    'ZIGGY': ['Classique|67f59b8976624c449f83e19eecb90d83|Jogan123', 'Warlock|c3c2898ec9884e5bb93ebe33a473815c|Jogan123'],
    'PIERCE': ['Classique|43eb10c9ac484e6ebe5fa4024b1abeb1|Jogan123'],
    'GIGI': ['Classique|74e19d7caa8543b4a3cdec1d4fa7f282|Jogan123', 'Scarecrow|450b66206d1945a685dd6bba93c649af|Jogan123'],
    'GLOWY': ['Classique|b3e5aaed8d0c4732918a3f61c0010547|Jogan123'],
    'SIRIUS': ['Classique|9523cc7e76764dd5a593a277d21a12cf|Jogan123'],
    'NAJIA': ['Classique|cf583c7bdd3f47b7a42c588aa694fa9e|Jogan123'],
    'DAMIAN': ['Classique|8ee0dcd89b6e4677b23acc5bf5ff9f8d|Jogan123'],
    'STARRNOVA': ['Classique|ff41c66ff506453fbfcce27c7434d6a7|Jogan123', 'Gingerbread|e459c6ce6d974679bca8d3d8940d90c1|Jogan123'],
    'BOLT': ['Classique|7c24b80e72574c74a21a9f8bbb1140f3|Jogan123'],
    'NORI': ['Classique|7f2c4401e88843b49c261923f30f5cba|Jogan123'],
    'WENDY': ['Classique|24b8b86c9cf3434fb6e7acc914c51dbd|Jogan123'],
    'COSMO': ['Classique|52f4ccc4b3b349ac953c87a7f4128701|Jogan123'],
    'VINCE': ['Classique|07d4ea713f944a2cb1577edf4e7c4ce3|Jogan123'],
    'THUNDERFROGS': ['Classique|8cf95ea287a949b09c4fe7cd9050e915|Jogan123'],
    'REY': ['Classique|509b560a418e4c35808601398b329ae3|Jogan123'],
    'RUBY': ['Classique|41567476d6e84cf48e2c336ade471a0f|Jogan123'],  };
  const key = (n) => String(n || '').toUpperCase().normalize('NFD').replace(/[^A-Z0-9]/g, '');
  const models = (n) => (RAW[key(n)] || []).map((x) => { const [label, uid, by, mv] = x.split('|'); return { label, uid, by, moves: mv === '~' }; });
  const src = (uid, calm) => `https://sketchfab.com/models/${uid}/embed?autostart=1&preload=1&dnt=1&ui_theme=dark&ui_hint=0&ui_stop=0&ui_help=0&ui_settings=0&ui_inspector=0&ui_annotations=0&ui_vr=0&camera=0&transparent=1&ui_controls=0&ui_watermark_link=0${calm ? '' : '&autospin=0.25'}`;
  const SEEN = 'zth-vitrine';

  function mount(api) {
    const { $, el, F, IMG, img, M } = api, nice = api.name, gone = new Set(); let cur = null, vi = 0, shown = '', sig = '', q = '', run = 0, only = false, popped = true;
    const btn = (cls, text, on, label) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = on; if (label) b.setAttribute('aria-label', label); return b; };
    const list = () => ((api.data() || {}).allBrawlers || []).slice().sort((a, b) => nice(a.name).localeCompare(nice(b.name), 'fr', { numeric: true }));
    const on = () => document.body.dataset.tab === 'vitrine', have = () => list().filter((b) => models(b.name).length);
    const own = () => new Map(((api.player() || {}).brawlers || []).map((b) => [b.name, b]));
    const start = (l) => { let s = null; try { s = localStorage.getItem(SEEN); } catch (_) {} const best = [...own().values()].sort((a, b) => b.trophies - a.trophies)[0]; return l.find((b) => b.name === s) || (best && l.find((b) => b.name === best.name)) || l[0]; };

    // Le lecteur n'existe que lorsque la page est ouverte : il est lourd, et il continuerait de tourner derrière les autres.
    function stop() { run++; shown = ''; $('viBox').replaceChildren(); }
    function play() {
      const v = cur && models(cur.name)[vi], box = $('viBox'); if (!on() || !v) { if (shown) stop(); return; } if (shown === v.uid) return; shown = v.uid; const mine = ++run;
      const wait = el('div', 'vi-wait'); wait.append(img(IMG.brawler(cur.id), null, ''), el('span', null, 'Chargement du modèle…')); box.replaceChildren(wait);
      if (navigator.onLine === false) { wait.lastChild.textContent = 'Les modèles 3D ont besoin d\'Internet.'; shown = ''; return; }
      const f = el('iframe'); f.title = nice(cur.name) + ' en 3D, ' + v.label; f.allow = 'autoplay; fullscreen; xr-spatial-tracking'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
      f.onload = () => { if (mine === run) setTimeout(() => { if (mine === run) wait.remove(); }, 500); }; f.src = src(v.uid, M.calm()); box.prepend(f);
      // Modèle retiré par son auteur : on passe au suivant. Si Sketchfab ne répond pas à cette question, le lecteur reste affiché.
      fetch('https://api.sketchfab.com/v3/models/' + v.uid).then((r) => { if (mine !== run || r.status !== 404) return; gone.add(v.uid); const n = models(cur.name).findIndex((x) => !gone.has(x.uid)); if (n >= 0) { vi = n; stage(); } else { box.replaceChildren(el('p', 'vi-msg', 'Ce modèle a été retiré par son auteur.')); } }).catch(() => {});
    }
    function stage() {
      if (!cur) return; const V = models(cur.name), v = V[vi], b = own().get(cur.name), p = api.player(); $('viT').textContent = $('viBig').textContent = nice(cur.name); $('viBig').style.setProperty('--n', Math.max(4, nice(cur.name).length));
      $('viS').textContent = b ? p.name + ' : ' + F(b.trophies) + ' trophées · niveau ' + b.power : p ? p.name + ' ne l\'a pas débloqué' : '';
      const seg = $('viV'); seg.hidden = V.length < 2; seg.replaceChildren(...V.map((x, i) => { const c = btn('', x.label, () => { vi = i; stage(); const n = seg.children[i]; if (n) n.focus({ preventScroll: true }); }); if (x.moves) { c.classList.add('mv'); c.setAttribute('aria-label', x.label + ', animé'); } c.setAttribute('aria-pressed', String(i === vi)); c.disabled = gone.has(x.uid); return c; })); { const n = seg.children[vi]; if (n) seg.scrollLeft = Math.max(0, n.offsetLeft - 60); }
      const a = el('a', null, v.by); a.href = 'https://sketchfab.com/3d-models/' + v.uid; a.target = '_blank'; a.rel = 'noopener'; $('viBy').replaceChildren('Modèle mis en ligne par ', a, ' sur Sketchfab.');
      document.querySelectorAll('#viG button').forEach((x) => { const y = x.dataset.b === cur.name; if (y) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); }); play();
    }
    function pick(b, top) { cur = b; vi = Math.max(0, models(b.name).findIndex((x) => !gone.has(x.uid))); try { localStorage.setItem(SEEN, b.name); } catch (_) {} stage(); if (top) scrollTo({ top: 0, behavior: M.calm() ? 'instant' : 'smooth' }); }
    const step = (d) => { const l = have(), i = l.findIndex((b) => b.name === cur.name); pick(l[(i + d + l.length) % l.length]); };
    function grid() {
      const g = $('viG'), n = api.norm(q), l = list().filter((b) => (!n || api.norm(b.name).includes(n)) && (!only || models(b.name).some((x) => x.moves)));
      [...$('viF').children].forEach((b, i) => b.setAttribute('aria-pressed', String(!!i === only)));
      g.replaceChildren(...l.map((b) => { const ok = models(b.name).length, c = btn('vi-b', null, () => pick(b, true), nice(b.name) + (ok ? '' : ', pas encore de modèle')); c.dataset.b = b.name; c.disabled = !ok; c.append(img(IMG.brawler(b.id), null, ''), el('span', null, nice(b.name))); if (models(b.name).some((x) => x.moves)) c.classList.add('mv'); if (cur && cur.name === b.name) c.setAttribute('aria-current', 'true'); return c; }));
      if (!l.length) g.replaceChildren(el('p', 'note', 'Aucun brawler ne correspond à ta recherche.'));
      const all = list(), h = have(); $('viN').textContent = h.length === all.length ? 'Les ' + F(all.length) + ' brawlers sont en 3D.' : F(h.length) + ' brawlers sur ' + F(all.length) + ' sont en 3D.';
    }
    function draw() {
      const l = have(); if (!l.length) { $('viCard').hidden = !!api.data(); return; } $('viCard').hidden = false;
      if (!cur) { cur = start(l); } const s = list().length + '|' + ((api.player() || {}).tag || ''); if (s !== sig) { sig = s; grid(); } stage();
    }
    // Plein écran : la scène passe au-dessus de tout sans changer de place dans la page, sinon le lecteur repartirait de zéro.
    const box = $('viStage'), root = document.documentElement, isFull = () => box.classList.contains('full'); let hid = [];
    const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); full(false); } }, pop = () => { popped = true; full(false); };
    function full(yes) {
      if (yes === isFull()) return; box.classList.toggle('full', yes); root.classList.toggle('vi-lock', yes); const b = $('viFull'); b.setAttribute('aria-pressed', String(yes)); b.setAttribute('aria-label', yes ? 'Quitter le plein écran' : 'Plein écran');
      if (yes) { for (let n = box; n && n !== document.body; n = n.parentElement) [...n.parentElement.children].forEach((x) => { if (x !== n && !x.inert && !/^(SCRIPT|STYLE)$/.test(x.tagName)) { x.inert = true; hid.push(x); } }); try { history.pushState({ vitrine: 1 }, '', location.href); popped = false; } catch (_) { popped = true; } document.addEventListener('keydown', key); addEventListener('popstate', pop); }
      else { hid.forEach((x) => { x.inert = false; }); hid = []; document.removeEventListener('keydown', key); removeEventListener('popstate', pop); if (!popped && history.state && history.state.vitrine) history.back(); popped = true; }
      b.focus({ preventScroll: true });
    }
    $('viFull').onclick = () => full(!isFull()); [...$('viF').children].forEach((b, i) => { b.onclick = () => { only = !!i; grid(); }; });
    $('viPrev').onclick = () => step(-1); $('viNext').onclick = () => step(1); $('viQ').oninput = (e) => { q = e.target.value; grid(); };
    new MutationObserver(() => { if (on()) { if (cur) stage(); } else { full(false); if (shown) stop(); } }).observe(document.body, { attributes: true, attributeFilter: ['data-tab'] });
    addEventListener('online', () => { if (on()) { shown = ''; play(); } });
    return { draw, has: (n) => models(n).length > 0, open: (n) => { const b = have().find((x) => x.name === n); if (!b) return; if (!sig) grid(); pick(b); api.setTab('vitrine', true, false, true); } };
  }
  return { models, key, src, names: Object.keys(RAW), mount };
});
