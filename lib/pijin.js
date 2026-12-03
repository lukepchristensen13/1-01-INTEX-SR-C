/*
 * Pijin for the public website.
 *
 * How it works: pages are written in English as usual. When a visitor picks Pijin
 * (the srca_lang cookie, shared with the field app), the finished HTML is passed through
 * translate() before it is sent. Each piece of text that matches a line in WORDS below is
 * swapped for its Pijin. Anything not in the list (names, project text from the database,
 * a sentence someone changed) simply stays in English, so nothing ever breaks.
 *
 * To fix or add a translation: edit WORDS. The English side must match the page text exactly
 * (spaces and line breaks don't matter).
 *
 * The Pijin is a DRAFT. It should be checked by a Pijin speaker at Solomon Rise & Care before launch.
 */

const WORDS = {
  // ---------- header, footer, privacy note ----------
  'Skip to content': 'Go stret long pej',
  'Our Work': 'Waka',            // menu label, kept short so the menu fits on one line
  'Impact Map': 'Map blong Risalt',
  'Our Businesses': 'Bisnis',    // menu label, kept short
  'Universities': 'Iunivesiti',
  'About': 'Abaotem Mifala',
  'Accountability': 'Ripot an Selen',
  'Contact': 'Kontak',
  'Listen': 'Lisin',
  'to this page': 'long disfala pej',
  'reading aloud': 'ridim nao',
  'Stop': 'Stop',
  'Get involved': 'Joenem Mifala',
  'Solomon Rise & Care Association home': 'Hom pej blong Solomon Rise & Care Association',
  'Main': 'Menu blong websaet',
  'Privacy policy': 'Rul blong praevesi',
  'Reports': 'Ripot',
  'Staff login': 'Staf log in',
  'Field app': 'Fil ap',
  'Accessibility': 'Isi fo evriwan',
  'We only use cookies to keep staff logged in, remember this message and remember your language.':
    'Mifala iusim cookies nomoa fo kipim staf insaet, fo tingim disfala mesij, an fo tingim langgus blong iu.',
  'OK': 'Oraet',
  'Privacy notice': 'Notis abaotem praevesi',

  // ---------- page titles ----------
  'Home': 'Hom',
  'About us': 'Abaotem mifala',
  'Our work': 'Waka blong mifala',
  'Impact map': 'Map blong risalt',
  'Our businesses': 'Bisnis blong mifala',
  'For donors and funders': 'Fo olketa dona an funda',
  'For universities': 'Fo olketa iunivesiti',
  'For businesses and NGOs': 'Fo olketa bisnis an NGO',
  'Contact us': 'Kontakem mifala',
  'University project board': 'Projek bod fo iunivesiti',

  // ---------- home ----------
  'Rising together, caring forever': 'Kirap tugeta, lukaftarem evritaem',
  'Clean water, safe homes, school and steady jobs for Solomon Islands families.':
    'Klin wata, sef haos, skul an waka wea stap olowe fo olketa famili long Solomon Aelan.',
  'Solomon Rise & Care is a Honiara charity with about 115 local staff. We build, teach and hire, and we show every result.':
    'Solomon Rise & Care hem wanfala jariti long Honiara wea garem samting olsem 115 lokol staf. Mifala bildim, tisim an haerem pipol, an mifala soem evri risalt.',
  'See our results': 'Lukim risalt blong mifala',
  'Our three pillars': 'Trifala pila blong mifala',
  'Basic needs': 'Olketa main nid',
  'Water tanks, washing stations and home repairs for widows, the elderly and single parents.':
    'Wata tank, ples fo wasim, an fiksim haos fo olketa wido, olo pipol an parens wea stap seleva.',
  'Learn more': 'Lanem moa',
  'about basic needs': 'abaotem olketa main nid',
  'Education': 'Edukesen',
  'School fees, uniforms, books and mentoring from nursery to Form 7.':
    'Skul fi, iunifom, buk an advaes, from nasri go kasem Fom 7.',
  'about education': 'abaotem edukesen',
  'Jobs & small business': 'Waka & smol bisnis',
  'Solomon Rise & Care businesses that hire, train and launch new business owners.':
    'Olketa bisnis blong Solomon Rise & Care wea haerem pipol, tisim olketa, an helpem olketa fo statem bisnis blong olketa seleva.',
  'about our businesses': 'abaotem bisnis blong mifala',
  'water stations': 'wata stesin',
  'students supported': 'studen wea mifala sapotim',
  'local jobs': 'lokol waka',
  'homes repaired': 'haos wea mifala fiksim',
  'From a first job to a business that hires others': 'From fes waka go kasem bisnis wea haerem nara pipol',
  'How our job-creation model works.': 'Hao nao mifala mekem waka fo pipol.',
  'Get a job': 'Kasem waka',
  'Community members are hired at an Solomon Rise & Care business.': 'Pipol long komuniti kasem waka long wanfala bisnis blong Solomon Rise & Care.',
  'Learn skills': 'Lanem skil',
  'Showing up, handling money, serving customers.': 'Kam long waka long taem, lukaftarem selen, an sevem olketa kastoma.',
  'Start a business': 'Statem bisnis',
  'With mentoring from Solomon Rise & Care and its partners.': 'Wetem advaes from Solomon Rise & Care an olketa patna blong hem.',
  'Hire others': 'Haerem nara pipol',
  'New owners create jobs, and the cycle repeats.': 'Olketa niu ona mekem waka fo nara pipol, an hem go olsem moa.',
  'so far.': 'kasem distaem.',
  'Shown at village level to protect families.': 'Mifala soem vilij nomoa fo protektem olketa famili.',
  'Open the full map →': 'Openem full map →',
  'See all businesses →': 'Lukim evri bisnis →',
  'About Solomon Rise & Care': 'Abaotem Solomon Rise & Care',
  'Started by a mission couple, run by Solomon Islanders': 'Wanfala mison kapol nao statem, an Solomon Aelanda nao ranem',
  'Corey and Janis Lindley founded Solomon Rise & Care after serving an 18-month mission in the Solomon Islands. Local Church leaders and Relief Society sisters identify families in need, and local staff do the work.':
    'Corey an Janis Lindley statem Solomon Rise & Care bihaen tufala duim 18-mans mison long Solomon Aelan. Olketa lokol lida blong Jos an olketa sista blong Relief Society nao faendem olketa famili wea nidim help, an lokol staf nao duim waka.',
  'Registered charitable trust · CT 134 of 2026 · Honiara': 'Rejista jariti tras · CT 134 of 2026 · Honiara',
  'Our story & board': 'Stori an bod blong mifala',
  'Annual reports': 'Ripot blong evri yia',
  'Where the money goes': 'Wea nao selen hem go',
  'Talk to a real person': 'Toktok wetem tru man o mere',
  "Donors, funders, universities and businesses: tell us how you'd like to help and the right person on our team will reply.":
    'Dona, funda, iunivesiti an bisnis: talem mifala hao nao iu laek helpem, an stret man o mere long tim blong mifala bae ansa.',
  'All contacts': 'Evri kontak',
  'I want to give': 'Mi laek givim',
  'University': 'Iunivesiti',
  'Business or NGO': 'Bisnis o NGO',
  'Children and two women in front of a new blue rainwater tank': 'Olketa pikinini an tufala mere long fored blong wanfala niu blu wata tank',
  'Schoolchildren in green uniforms with visitors': 'Olketa skul pikinini long grin iunifom wetem olketa visita',
  'Women with phones and worksheets at a small-business class': 'Olketa mere wetem fon an pepa long wanfala klas abaotem smol bisnis',
  'Results': 'Risalt',
  'Map of Solomon Rise & Care projects in the Solomon Islands': 'Map blong olketa projek blong Solomon Rise & Care long Solomon Aelan',
  'Founders Corey and Janis Lindley with a local man at a new water tank':
    'Corey an Janis Lindley, tufala wea statem Solomon Rise & Care, wetem wanfala lokol man long niu wata tank',

  // ---------- our work + pillar pages ----------
  'Three pillars, one goal: families who can stand on their own. Choose a pillar to see its goals, projects, stories and results.':
    'Trifala pila, wanfala gol: olketa famili wea save stanap seleva. Siusim wanfala pila fo lukim olketa gol, projek, stori an risalt blong hem.',
  'Goals, projects and stories →': 'Gol, projek an stori →',
  'Our goals': 'Gol blong mifala',
  'water & sanitation stations': 'wata & toelet stesin',
  'How we count': 'Hao nao mifala kaontem',
  'One home, start to finish': 'Wanfala haos, from stat go kasem finis',
  'Before': 'Bifoa',
  'The build': 'Taem mifala bildim',
  'After': 'Bihaen',
  'Success stories': 'Gud stori',
  'Stories are recorded by our field staff and shared only with the permission of everyone in them. A parent or guardian gives permission for children.':
    'Fil staf blong mifala nao raetem olketa stori, an mifala sherem olketa nomoa sapos evriwan insaet long stori letem mifala. Parens o gadian nao givim pemisen fo olketa pikinini.',
  'Recent photos from the field': 'Niu foto from fil',
  'Help this work grow': 'Helpem disfala waka fo grou',
  'Every gift and partnership is tracked through to results like these.': 'Mifala falom evri presen an patnaship go kasem risalt olsem olketa ia.',
  'Fund a water tank or home repair': 'Peim wata tank o fiksim haos',
  'A rusted, patched iron shack with gaps in its walls': 'Wanfala olo haos aean wea rasta an garem hol long wol',
  'A new timber house frame on steel posts': 'Niu frem blong haos timba antap long stil pos',
  'A finished blue stilt house with its own water tank': 'Wanfala blu haos antap long pos wea finis, wetem wata tank blong hem seleva',
  'Sponsor a student, or bring a university team': 'Sapotim wanfala studen, o tekem kam wanfala tim from iunivesiti',
  'workers started their own business': 'wakaman statem bisnis blong olketa seleva',
  'Progress to self-sustaining:': 'Hao klosap nao fo stanap seleva:',
  'See every business profile →': 'Lukim evri bisnis →',

  // ---------- impact map ----------
  'Every pin is a project our field staff recorded and our team approved. Click a pin to see what was done.':
    'Evri pin hem wanfala projek wea fil staf blong mifala raetem an tim blong mifala oraetem. Presim wanfala pin fo lukim wanem nao olketa duim.',
  'Clean water': 'Klin wata',
  'Home repair': 'Fiksim haos',
  'Solomon Rise & Care business': 'Bisnis blong Solomon Rise & Care',
  'To protect families, locations are shown at village level, never exact homes.':
    'Fo protektem olketa famili, mifala soem vilij nomoa, no eni stret haos.',
  'Projects on the map': 'Projek long map',
  'The same projects as the map, as a list.': 'Sem projek olsem long map, long wanfala lis.',
  'Solomon Rise & Care projects shown on the map': 'Projek blong Solomon Rise & Care wea stap long map',
  'Project': 'Projek',
  'Type': 'Kaen',
  'Place': 'Ples',
  'People served': 'Haomas pipol kasem help',
  'Last update': 'Las taem mifala apdetem',
  'Map key': 'Ki blong map',

  // ---------- get involved ----------
  'Pick the path that fits you. Each one ends with a short form that goes straight to a real person at Solomon Rise & Care.':
    'Siusim rod wea fitim iu. Evriwan hem finis wetem wanfala sotfala fom wea go stret long tru man o mere long Solomon Rise & Care.',
  'Individuals & foundations': 'Wan wan pipol & faondesen',
  'Donors and funders': 'Dona an funda',
  'Fund water tanks, home repairs, school fees and new businesses, and see the results from our field data.':
    'Peim wata tank, fiksim haos, skul fi an niu bisnis, an lukim risalt from olketa ripot blong fil staf blong mifala.',
  'Give or fund a project →': 'Givim o peim wanfala projek →',
  'Students & faculty': 'Studen & tisa',
  'Take on a real problem from our project board, get funding at each milestone, and see your work used in the Solomon Islands.':
    'Tekem wanfala tru problem from projek bod blong mifala, kasem selen long evri stej, an lukim waka blong iu long Solomon Aelan.',
  'See open problems →': 'Lukim olketa problem wea open →',
  'Companies & NGOs': 'Kampani & NGO',
  'Businesses and NGOs': 'Bisnis an NGO',
  'Partner with an Solomon Rise & Care business, offer expertise or mentoring, or donate equipment and supplies.':
    'Waka tugeta wetem wanfala bisnis blong Solomon Rise & Care, sherem save o advaes blong iu, o givim olketa ekuipmen an samting.',
  'Partner with us →': 'Waka tugeta wetem mifala →',

  // donors
  '/ Donors and funders': '/ Dona an funda',
  'Your gift goes to families chosen by local leaders who know them, and every result we show comes from records our field staff make on site.':
    'Presen blong iu go long olketa famili wea lokol lida wea save olketa nao siusim, an evri risalt wea mifala soem hem kam from ripot wea fil staf blong mifala raetem long ples.',
  'What your gift can do': 'Wanem nao presen blong iu save duim',
  'A water station:': 'Wanfala wata stesin:',
  "a rain tank, washing sink, toilet and shower at a family's home.": 'wata tank, sink fo wasim, toelet an sawa long haos blong wanfala famili.',
  'A safe home:': 'Wanfala sef haos:',
  'repairs and storm-proofing for a widow, an elderly couple or a single parent.':
    'fiksim haos an mekem hem strong fo saeklon, fo wanfala wido, olo kapol o parens wea stap seleva.',
  'A year of school:': 'Wanfala yia long skul:',
  'fees, a uniform and books for a child from nursery to Form 7.': 'skul fi, iunifom an buk fo wanfala pikinini from nasri go kasem Fom 7.',
  'A new business:': 'Wanfala niu bisnis:',
  'start-up costs for an Solomon Rise & Care business that hires and trains local workers.':
    'selen fo statem wanfala bisnis blong Solomon Rise & Care wea haerem an tisim lokol wakaman.',
  'How giving works': 'Hao nao fo givim',
  "Tell us what you'd like to support using the short form.": 'Talem mifala wanem nao iu laek sapotim long sotfala fom.',
  'Our co-founder replies personally, usually within a few business days.': 'Man wea statem Solomon Rise & Care bae ansa seleva, plande taem insaet long samfala de.',
  "We agree on the project and how you'll give.": 'Iumi agri long projek an hao nao iu bae givim.',
  'You get updates built from approved field records, with photos shared with permission.':
    'Iu kasem nius from olketa fil ripot wea mifala oraetem, wetem foto wea pipol letem mifala fo sherem.',
  'Foundations and institutional funders': 'Faondesen an olketa big funda',
  'Review our': 'Lukluk long',
  'governance documents, reports and where the money goes': 'olketa pepa blong gavanens, ripot, an wea nao selen hem go',
  ". We're glad to send a proposal or budget for a specific project.": '. Mifala hapi fo sendem propsol o bajet fo wanfala projek.',
  'See the results first': 'Lukim risalt fastaem',
  'Every project is on the': 'Evri projek hem stap long',
  'impact map': 'map blong risalt',
  ', and each pillar page shows its results with the date they were counted.': ', an evri pila pej soem risalt blong hem wetem de wea mifala kaontem.',
  "Who you'll talk to": 'Hu nao bae iu toktok wetem',
  'Corey Lindley, co-founder, answers donor and funder messages. See': 'Corey Lindley, wea statem Solomon Rise & Care, ansarem mesij from olketa dona an funda. Lukim',
  'all contacts': 'evri kontak',
  'Ready to give?': 'Iu redi fo givim?',
  'The form opens with "donor" already selected. Foundations can choose "foundation or funder".':
    'Fom bae open wetem "dona" wea mifala siusim finis. Faondesen save siusim "faondesen o funda".',
  "I'm an individual donor": 'Mi wanfala dona',
  'I represent a foundation': 'Mi stap fo wanfala faondesen',

  // businesses and NGOs
  "Solomon Rise & Care's job model is simple: a job first, then a business of their own, then jobs for others. Partners help each step go further.":
    'Rod blong Solomon Rise & Care fo waka hem isi: fastaem wanfala waka, then bisnis blong olketa seleva, then waka fo nara pipol. Olketa patna helpem evri step fo go farawe moa.',
  'Ways to partner': 'Rod fo waka tugeta',
  'Share expertise': 'Sherem save blong iu',
  'Mentor a manager, train a crew, or help plan a new pilot such as our farming or café businesses.':
    'Advaesim wanfala manija, tisim wanfala grup, o helpem plan fo niu traeaot olsem bisnis blong mifala fo gaden o kafe.',
  'Give in kind': 'Givim samting',
  'Tools, building materials, water tanks, school supplies or equipment for a new business.':
    'Tul, samting fo bildim haos, wata tank, samting fo skul o ekuipmen fo niu bisnis.',
  'NGO partnerships': 'Patnaship wetem NGO',
  'our current partners': 'patna blong mifala distaem',
  "Let's talk": 'Iumi toktok',
  'The form opens with "business or NGO" already selected.': 'Fom bae open wetem "bisnis o NGO" wea mifala siusim finis.',
  'Partner with Solomon Rise & Care': 'Waka tugeta wetem Solomon Rise & Care',

  // universities
  'Give your students a real client, a real problem and real impact. Solomon Rise & Care posts open problems, funds the teams it selects, and releases funding at each milestone.':
    'Givim studen blong iu wanfala tru klaen, tru problem an tru risalt. Solomon Rise & Care putum olketa problem wea open, peim olketa tim wea hem siusim, an givim selen long evri stej.',
  'How the project board works': 'Hao nao projek bod hem waka',
  'Browse open problems on the': 'Lukluk long olketa problem wea open long',
  'university project board': 'projek bod fo iunivesiti',
  'Your team applies with a short plan.': 'Tim blong iu aplae wetem sotfala plan.',
  'Solomon Rise & Care reviewers score every application against a published rubric.': 'Olketa riviua blong Solomon Rise & Care makem evri aplikesen wetem wanfala rubrik wea evriwan save lukim.',
  'Selected teams get a private progress page and funding released at each milestone, after a short progress report.':
    'Olketa tim wea mifala siusim kasem praevet pej fo progres, an selen long evri stej bihaen sotfala ripot.',
  'Open problems right now': 'Problem wea open distaem',
  "Have an idea that isn't on the board?": 'Iu garem aedia wea no stap long bod?',
  'Send it to us. The form opens with "university" already selected.': 'Sendem kam long mifala. Fom bae open wetem "iunivesiti" wea mifala siusim finis.',
  'See the project board': 'Lukim projek bod',
  'Real problems from Solomon Rise & Care for university student teams. Apply with a short plan; selected teams receive funding released at each milestone.':
    'Tru problem from Solomon Rise & Care fo olketa tim blong studen long iunivesiti. Aplae wetem sotfala plan; olketa tim wea mifala siusim kasem selen long evri stej.',
  'Open problems': 'Problem wea open',
  'Funding up to': 'Selen go kasem',
  'How it works': 'Hao nao hem waka',
  'Choose a problem and apply with your team and plan.': 'Siusim wanfala problem an aplae wetem tim an plan blong iu.',
  'Solomon Rise & Care reviewers score each application with the rubric on this page.': 'Olketa riviua blong Solomon Rise & Care makem evri aplikesen wetem rubrik long disfala pej.',
  'Selected teams agree on milestones and get a private progress page.': 'Olketa tim wea mifala siusim agri long olketa stej an kasem praevet pej fo progres.',
  "At each milestone, your team posts a short progress report and Solomon Rise & Care releases that milestone's funding.":
    'Long evri stej, tim blong iu putum sotfala ripot an Solomon Rise & Care givim selen fo datfala stej.',
  'How applications are scored': 'Hao nao mifala makem aplikesen',
  'Scoring rubric': 'Rubrik fo makem',
  'Criterion': 'Samting fo makem',
  'Points': 'Maka',
  'Total': 'Evriwan',

  // our businesses page
  'reliability, money and customers': 'kam long taem, selen an kastoma',
  'have started their own business': 'statem bisnis blong olketa seleva finis',
  'and the cycle repeats': 'an hem go olsem moa',
  'employees ·': 'wakaman ·',
  'graduates now run their own business': 'pipol wea finisim trening ranem bisnis blong olketa seleva distaem',
  'Offer to mentor a new owner': 'Ofa fo advaesim wanfala niu ona',

  // accountability
  'How results are counted': 'Hao nao mifala kaontem risalt',
  'Field staff record each visit on the Solomon Rise & Care field app, with GPS and photos. A staff member in our office checks every entry before it counts. The numbers on this website are calculated from approved entries only, and each one shows the date it was last updated.':
    'Fil staf raetem evri visit long fil ap blong Solomon Rise & Care, wetem GPS an foto. Wanfala staf long ofis blong mifala jekem evri ripot bifoa mifala kaontem. Olketa namba long disfala websaet kam from ripot wea mifala oraetem nomoa, an evriwan soem de wea mifala apdetem las taem.',
  'Photos and stories are shared only with the permission of the people in them (a parent or guardian for children), and come down as soon as permission is withdrawn.':
    'Mifala sherem foto an stori nomoa sapos pipol insaet letem mifala (parens o gadian fo olketa pikinini), an mifala tekemaot kwiktaem sapos olketa no letem moa.',
  'See every project on the map →': 'Lukim evri projek long map →',
  'Solomon Rise & Care also sends a report to its donors every month.': 'Solomon Rise & Care sendem tu wanfala ripot go long olketa dona evri mans.',
  'Become a donor': 'Kamap dona',
  'to receive them.': 'fo kasem olketa.',
  'Governance': 'Gavanens',
  'Registered charitable trust': 'Rejista jariti tras',
  'Trust deed:': 'Pepa blong tras:',
  'available to funders on request.': 'funda save askem.',
  'Ask for a copy': 'Askem kopi',

  // ---------- about ----------
  'Rising together, caring forever. Uplifting families in the Solomon Islands by bridging the gap between need and opportunity.':
    'Kirap tugeta, lukaftarem evritaem. Mifala liftimap olketa famili long Solomon Aelan taem mifala joenem nid wetem janis.',
  'Our story': 'Stori blong mifala',
  "Corey and Janis Lindley started Solomon Rise & Care Association after an 18-month mission in the Solomon Islands for The Church of Jesus Christ of Latter-day Saints. They saw families carrying water every day, homes that couldn't stand a storm, and children missing school because of fees.":
    'Corey an Janis Lindley statem Solomon Rise & Care Association bihaen tufala duim 18-mans mison long Solomon Aelan fo The Church of Jesus Christ of Latter-day Saints. Tufala lukim olketa famili wea karim wata evri de, olketa haos wea no save stanap long big win, an olketa pikinini wea no go long skul bikos olketa no garem selen fo skul fi.',
  'They founded Solomon Rise & Care so the help would keep going. Corey was CFO of Nu Skin and CFO and CEO of doTERRA. Janis founded Bridle Up Hope Mapleton, an equine-therapy nonprofit.':
    'Tufala statem Solomon Rise & Care mekem help hem go ahed olowe. Corey hem CFO blong Nu Skin, an CFO an CEO blong doTERRA. Janis statem Bridle Up Hope Mapleton, wanfala jariti wea iusim hos fo helpem pipol.',
  'Today about 115 Solomon Islanders do the work. Local Church leaders and Relief Society sisters identify families in genuine need, a committee decides with donors, and Solomon Rise & Care reports to donors every month.':
    'Distaem, samting olsem 115 Solomon Aelanda nao duim waka. Olketa lokol lida blong Jos an olketa sista blong Relief Society nao faendem olketa famili wea tru nidim help, wanfala komiti disaed wetem olketa dona, an Solomon Rise & Care ripot go long olketa dona evri mans.',
  'What we do': 'Wanem nao mifala duim',
  'Tuition from nursery through Form 7, uniforms and books for families in genuine need, mentoring, and access to higher education and vocational training.':
    'Skul fi from nasri go kasem Fom 7, iunifom an buk fo olketa famili wea tru nidim help, advaes, an rod fo go long iunivesiti an trening fo waka.',
  'Housing': 'Haos',
  'Structural repairs for widows, the elderly and single parents, and reinforcement against disasters.':
    'Fiksim haos fo olketa wido, olo pipol an parens wea stap seleva, an mekem haos strong fo disasta.',
  'Clean water & sanitation': 'Klin wata & toelet',
  'Water tanks, washing sinks and hygiene promotion.': 'Wata tank, sink fo wasim, an tisim pipol fo stap klin.',
  'Jobs & humanitarian help': 'Waka & help long taem blong trabol',
  'Small businesses that hire local people, plus emergency aid and support for families with disabilities.':
    'Smol bisnis wea haerem lokol pipol, an tu help long taem blong disasta an sapot fo olketa famili wea garem pipol wetem disabiliti.',
  'Board & leadership': 'Bod & lida',
  "Day-to-day work is led by Solomon Rise & Care's local team in Honiara, where about 115 Solomon Islanders are employed.":
    'Lokol tim blong Solomon Rise & Care long Honiara nao lidim waka evri de, an samting olsem 115 Solomon Aelanda garem waka long hem.',
  'Legal status': 'Lo staetas',
  'Solomon Rise & Care Association is a registered charitable trust in the Solomon Islands,':
    'Solomon Rise & Care Association hem wanfala rejista jariti tras long Solomon Aelan,',
  ', established in 2025.': ', wea statap long 2025.',
  'Families are identified by local Church leaders and Relief Society sisters, a committee decides with donors, and Solomon Rise & Care reports to donors every month. Accounts are kept on a cash basis.':
    'Olketa lokol lida blong Jos an olketa sista blong Relief Society nao faendem olketa famili, wanfala komiti disaed wetem olketa dona, an Solomon Rise & Care ripot go long olketa dona evri mans. Mifala kipim akaon long kaes besis.',
  'Reports, governance documents and where the money goes →': 'Ripot, pepa blong gavanens an wea nao selen hem go →',
  'Current partners': 'Patna blong mifala distaem',
  'In discussion': 'Mifala storeim yet',
  'Become a partner →': 'Kamap patna →',

  // ---------- contact ----------
  "Tell us a little about yourself and how you'd like to help. A real person on our team will reply.":
    'Talem mifala lelebet abaotem iu an hao nao iu laek helpem. Wanfala tru man o mere long tim blong mifala bae ansa.',
  'Who will reply': 'Hu nao bae ansa',
  'Honiara office: PO Box 739 · +677 715 0132 · +677 756 6868': 'Ofis long Honiara: PO Box 739 · +677 715 0132 · +677 756 6868',
  'I am a…': 'Mi wanfala…',
  'Choose one': 'Siusim wanfala',
  'Individual donor': 'Dona (wan man o mere)',
  'Foundation or funder': 'Faondesen o funda',
  'Volunteer or mentor': 'Volontia o advaesa',
  'Other': 'Nara samting',
  'Name': 'Nem',
  'Email': 'Imel',
  'Phone (optional)': 'Fon (sapos iu laekem)',
  'Organization and role (optional)': 'Oganaesesen an waka blong iu (sapos iu laekem)',
  'Country or state': 'Kantri o steit',
  'Which areas interest you?': 'Wanem nao iu interes long hem?',
  'Message': 'Mesij',
  'Send me occasional updates': 'Sendem mi nius samfala taem',
  'I agree to be contacted by Solomon Rise & Care about my message (': 'Mi agri fo Solomon Rise & Care kontakem mi abaotem mesij blong mi (',
  'privacy policy': 'rul blong praevesi',
  'Send message': 'Sendem mesij',
  'Thank you!': 'Tanggio tumas!',
  "Your message has been sent. We'll reply by email.": 'Mesij blong iu hem go finis. Mifala bae ansa long imel.',
  'Tell us who you are.': 'Talem mifala hu nao iu.',
  'Enter your name.': 'Raetem nem blong iu.',
  'Enter a valid email.': 'Raetem imel wea stret.',
  'Enter your country or state.': 'Raetem kantri o steit blong iu.',
  'Write a short message.': 'Raetem sotfala mesij.',
  'Please agree to be contacted so we can reply.': 'Plis agri fo mifala kontakem iu, mekem mifala save ansa.',
  'Too many messages from your connection. Please try again later.': 'Iu sendem staka mesij tumas. Plis traem moa bihaen.',
  // ---------- extra lines on the businesses, universities, pillar and accountability pages ----------
  "Where the money goes, how we're governed, and the reports we share with donors.":
    'Wea nao selen hem go, hao nao mifala ranem Solomon Rise & Care, an olketa ripot wea mifala sherem wetem olketa dona.',
  ', Solomon Islands, CT 134 of 2026': ', Solomon Aelan, CT 134 of 2026',
  'Each Solomon Rise & Care business hires local people and teaches them to run a business. Our goal is for every one to pay its own way.':
    'Evri bisnis blong Solomon Rise & Care haerem lokol pipol an tisim olketa hao fo ranem bisnis. Gol blong mifala hem fo evri bisnis save peim seleva olketa kost blong hem.',
  'How an Solomon Rise & Care business grows': 'Hao nao bisnis blong Solomon Rise & Care hem grou',
  'working at Solomon Rise & Care businesses now': 'waka long olketa bisnis blong Solomon Rise & Care distaem',
  '/ Businesses and NGOs': '/ Bisnis an NGO',
  'Buy from or invest in an Solomon Rise & Care business': 'Baem samting from, o putum selen long, wanfala bisnis blong Solomon Rise & Care',
  'Our businesses employ local people and work toward paying their own way. See their progress on':
    'Bisnis blong mifala givim waka long lokol pipol an traem fo peim seleva olketa kost blong olketa. Lukim progres blong olketa long',
  "Work with us in the Solomon Islands. We're exploring a pilot with World Vision; see":
    'Waka wetem mifala long Solomon Aelan. Mifala storeim wanfala traeaot wetem World Vision; lukim',
  '/ Universities': '/ Iunivesiti',
  'Other ways to help': 'Nara rod fo helpem',
  'Faculty can mentor Solomon Rise & Care staff, run a class project, or connect students with BYU Pathway Worldwide study paths.':
    'Olketa tisa save advaesim staf blong Solomon Rise & Care, ranem wanfala klas projek, o helpem olketa studen fo kasem rod fo stadi wetem BYU Pathway Worldwide.',
  'Corey Lindley, co-founder, coordinates university partnerships. See': 'Corey Lindley, wea statem Solomon Rise & Care, lukaftarem waka wetem olketa iunivesiti. Lukim',
  'Contact us as a university': 'Kontakem mifala olsem iunivesiti',
  'Results so far': 'Risalt kasem distaem',
  'Projects': 'Projek',
  'See them on the impact map →': 'Lukim olketa long map blong risalt →',
  'local jobs today': 'lokol waka distaem',
  'Partner with an Solomon Rise & Care business': 'Waka tugeta wetem wanfala bisnis blong Solomon Rise & Care',
  // new contact form fields
  '(required for organizations)': '(mas raetem sapos iu kam from oganaesesen)',
  '(required)': '(mas raetem)',
  '(optional)': '(sapos iu laekem)',
  'Organization and role': 'Oganaesesen an waka blong iu',
  'University and program': 'Iunivesiti an program',
  '(universities only)': '(fo iunivesiti nomoa)',
  'e.g. BYU, Information Systems': 'olsem BYU, Information Systems',
  'United States': 'Amerika',
  'Other countries': 'Nara kantri',
  'Other country': 'Nara kantri',
  'What kind of support?': 'Wanem kaen help nao iu laek givim?',
  'Funding': 'Selen',
  'Student projects': 'Projek blong studen',
  'Mentoring': 'Advaes',
  'Expertise': 'Save blong iu',
  'In-kind (equipment or supplies)': 'Givim samting (ekuipmen o saplae)',
  'Giving range': 'Haomas nao iu tingting fo givim',
  '(donors and funders only)': '(fo dona an funda nomoa)',
  'Under $1,000': 'Andanit long $1,000',
  '$25,000 or more': '$25,000 o moa',
  'Choose your country or state.': 'Siusim kantri o steit blong iu.',
  'Enter your organization and role.': 'Raetem oganaesesen an waka blong iu.',
  'Choose at least one area that interests you.': 'Siusim wanfala samting wea iu interes long hem.',
  'Choose at least one type of support.': 'Siusim wanfala kaen help.',
  'Choose a giving range.': 'Siusim haomas nao iu tingting fo givim.',
  'Enter your university and program.': 'Raetem iunivesiti an program blong iu.',
};

// Pages with their own text translated. Other pages show a short "English only" note.
const TRANSLATED_VIEWS = new Set([
  'home', 'our-work', 'pillar', 'impact-map', 'get-involved', 'get-involved-donors',
  'get-involved-businesses', 'get-involved-universities', 'about', 'contact', 'businesses',
  'university', 'accountability',
]);

const norm = (s) => s.replace(/\s+/g, ' ').trim();
const LOOKUP = new Map(Object.entries(WORDS).map(([en, pjn]) => [norm(en), pjn]));

function decode(s) {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
}
const escText = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => escText(s).replace(/"/g, '&quot;');

// Swap one piece of text, keeping the spaces around it.
function swap(raw, esc) {
  const text = decode(raw);
  const key = norm(text);
  if (!key) return raw;
  const pjn = LOOKUP.get(key);
  if (pjn == null) return raw;
  const lead = text.match(/^\s*/)[0];
  const trail = text.match(/\s*$/)[0];
  return lead + esc(pjn) + trail;
}

const ATTRS = /(\s(?:alt|aria-label|placeholder|title|data-stop|data-stop-hint)=")([^"]*)(")/gi;
const SKIP = /^<(script|style|textarea)\b/i;

function translate(html) {
  const parts = html.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<textarea\b[\s\S]*?<\/textarea>|<!--[\s\S]*?-->|<[^>]+>)/i);
  let inTitle = false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p) continue;
    if (p[0] === '<') {
      if (SKIP.test(p) || p.startsWith('<!--')) continue;
      if (/^<title\b/i.test(p)) inTitle = true;
      else if (/^<\/title>/i.test(p)) inTitle = false;
      if (p[1] !== '/' && p[1] !== '!') parts[i] = p.replace(ATTRS, (m, a, v, b) => a + swap(v, escAttr) + b);
    } else if (inTitle) {
      // "Home | Solomon Rise & Care Association": translate the part before the bar
      const bar = p.indexOf(' | ');
      parts[i] = bar > 0 ? swap(p.slice(0, bar), escText) + p.slice(bar) : swap(p, escText);
    } else {
      parts[i] = swap(p, escText);
    }
  }
  return parts.join('');
}

// Read the language choice. Same cookie and values as the field app: "en" or "pjn".
function langOf(req) {
  const m = /(?:^|;\s*)srca_lang=(\w+)/.exec(req.headers.cookie || '');
  return m && m[1] === 'pjn' ? 'pjn' : 'en';
}

module.exports = { WORDS, TRANSLATED_VIEWS, translate, langOf };
