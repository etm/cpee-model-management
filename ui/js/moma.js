let gstage;
var gdir;
var selections = [];
var updating = false;
var updating_counter = 0;
var fingerprint = "";
var es_lost = false;

function copy_all() {
  selections.forEach((name) => {
    $.ajax({
      type: "PUT",
      url: "server/" + name,
      data: { dupdir: gdir }
    });
  });
  unmark_all();
}
function move_all() {
  selections.forEach((name) => {
    $.ajax({
      type: "PUT",
      url: "server/" + name,
      data: { movedir: gdir }
    });
  });
  unmark_all();
}
function dialogue(cls,target,text,action) {
  // opens the dialogue at target, action is called by its button. text is the label of the item
  let dlg = $('ui-dialogue.' + cls);
  $('span.name',dlg).text(text);
  uidash_dialogue(dlg,target);
  dlg.off('click.action').on('click.action','button',() => action(dlg));
  return dlg;
}
function plain(name) {
  return name.replace(/\.xml$/,'').replace(/\.dir$/,'');
}
function ask_name(cls,name,target,send) {
  // the dialogue asks for a new name (without extension), send gets it when it is ok
  let ext = (name.match(/\.(xml|dir)$/) || [''])[0];
  let dlg = dialogue(cls,target,plain(name),() => submit());
  let inp = $('input',dlg);
  inp.val(plain(name)).off('.name');
  inp.on('input.name',() => inp[0].setCustomValidity(''));
  inp.on('keydown.name',(e) => { if (e.key == 'Enter') { e.preventDefault(); submit(); } });
  inp[0].setCustomValidity('');
  inp.focus().select();
  let submit = () => {
    if (!inp[0].reportValidity()) { return; }
    let nname = inp.val();
    if (cls == 'rename' && nname + ext == name) { uidash_dialogue_close(dlg); return; }
    if ($('#models td[data-class=name]').filter((i,e) => $(e).attr('data-full-name') == nname + ext).length > 0) {
      inp[0].setCustomValidity(inp.attr('data-exists'));
      inp[0].reportValidity();
      return;
    }
    uidash_dialogue_close(dlg);
    send(nname);
  };
}

function delete_all(target) {
  dialogue('deleteall',target,selections.length + (selections.length == 1 ? ' marked entry' : ' marked entries'),(dlg) => {
    uidash_dialogue_close(dlg);
    selections.forEach((name) => {
      $.ajax({
        type: "DELETE",
        url: "server/" + name
      });
    });
    unmark_all();
  });
}
function unmark_all() {
  selections = [];
  $('[data-class=special]').attr('class','invisible');
  $('td.selected').removeClass('selected');
}
function shift_all(to) {
  selections.forEach((name) => {
    $.ajax({
      type: "PUT",
      url: "server/" + name,
      data: { stage: to }
    });
  });
  unmark_all();
}

function move_it(name,todir) {
  $.ajax({
    type: "PUT",
    url: "server/" + gdir + name,
    data: { movedir: todir }
  });
}
function shift_it(name,to) {
  $.ajax({
    type: "PUT",
    url: "server/" + gdir + name,
    data: { stage: to }
  });
}
function rename_it(name,target) {
  ask_name('rename',name,target,(newname) => {
    $.ajax({
      type: "PUT",
      url: "server/" + gdir + name,
      data: { new: newname }
    });
  });
}
function duplicate_it(name,target) {
  ask_name('duplicate',name,target,(newname) => {
    $.ajax({
      type: "PUT",
      url: "server/" + gdir + name,
      data: { dupdir: gdir, dupname: newname }
    });
  });
}
function mark_it(tar) {
  tar.toggleClass('selected');
  if (tar.hasClass('selected')) {
    selections.push(tar.attr('data-path'));
  } else {
    selections = selections.filter(item => item !== tar.attr('data-path'));
  }
  if (selections.length > 0) {
    $('[data-class=special]').attr('class','');
  } else {
    $('[data-class=special]').attr('class','invisible');
  }
}
function delete_it(name,target) {
  dialogue('delete',target,plain(name),(dlg) => {
    uidash_dialogue_close(dlg);
    $.ajax({
      type: "DELETE",
      url: "server/" + gdir + name
    });
  });
}

function moma_init() {
  var es = new EventSource('server/management/');
  es.onopen = function() {
    console.log('design open');
    if (es_lost) {
      es_lost = false;
      paint(gdir,gstage,false);
    }
  };
  es.onmessage = function(e) {
    paint(gdir,gstage);
  };
  es.onerror = function() {
    console.log('design error');
    es_lost = true;
    setTimeout(function(){ if (es.readyState == 2) { moma_init() } }, 5000);
  };
}

function possibly_paint() {
  if (updating_counter > 0 && updating != true) {
    updating_counter = 0;
    paint(gdir,gstage);
  }
}

function paint(pdir,gstage,statesave=true) {
  if (updating == true) { updating_counter += 1; return };
  updating = true;
  gdir = (pdir + '/').replaceAll(/\/+/g,'/').replace(/^\/*/,'');

  $('div.breadcrumb .added').remove();

  document.title = $('html head title').attr('data-orig') + (gdir == '' ? '' :  ' - ' + gdir.replace(/\.dir|\.xml/g,''));
  if (statesave) {
    history.pushState({gstage: gstage, gdir: gdir}, '', window.location.pathname + '?stage=' + gstage + '&dir=' + gdir);
  }
  $('div.breadcrumb span.crumb').attr('onclick','paint("","' + gstage + '")');

  let adddir = '';
  let node;
  gdir.split('/').filter((ele) => ele != '').forEach((ele,i) => {
    adddir += ele + '/';
    node = $('div.breadcrumb').append('<span class="separator added">/</span><span class="crumb added" onclick="paint(\'' + adddir + '\',\'' + gstage + '\')">' + ele.replace('.dir','') + '</span>');
  });

  $.ajax({
    type: "GET",
    url: "server/" + gdir,
    data: { stage: gstage },
    success: function(res,status,request) {
      let fp = request.getResponseHeader('cpee-moma-fingerprint');
      if (fp != fingerprint) {
        $('#models tbody').empty();
        fingerprint = fp;
        let tempcont = [];
        $(res).each(function(k,data) {
          if (data.type == 'dir') {
            let dp = gdir + data['name'] + '/';
            var clone = document.importNode(document.querySelector('#folder').content,true);
            $('[data-class=folder]',clone).attr('data-path',dp);
            if (selections.includes(dp)) { $('[data-class=folder]',clone).toggleClass('selected'); }
            $('[data-class=name] a',clone).text(data['name'].replace(/\.dir$/,''));
            $('[data-class=name]',clone).attr('data-full-name',data['name']);
            $('[data-class=name] a',clone).attr('href','javascript:paint("' + gdir + '/' + data['name'] + '","' + gstage + '")');
          } else {
            let dp = gdir + data['name'];
            var clone = document.importNode(document.querySelector('#model').content,true);
            $('[data-class=model]',clone).attr('data-path',dp);
            if (selections.includes(dp)) { $('[data-class=model]',clone).toggleClass('selected'); }
            $('[data-class=name] a',clone).text(data['name']);
            $('[data-class=name]',clone).attr('data-full-name',data['name']);
            $('[data-class=name] a',clone).attr('href','server/' + gdir + data['name'] + '/open?stage=' + gstage);
            $('[data-class=force] a',clone).attr('href','server/' + gdir + data['name'] + '/open-new?stage=' + gstage);
            $('[data-class=raw] a',clone).attr('href','server/' + gdir + data['name']);

            $('[data-class=guarded] abbr',clone).attr('title',data['guarded'] || '');
            $('[data-class=guarded] abbr',clone).text((data['guarded'] || '').match(/none/i) ? '' : (data['guarded'] || '').charAt(0).toUpperCase());
            $('[data-class=resource]',clone).text(data['guarded_id'] || '');

            if (data['guarded']) {
              $('[data-class=guarded] abbr',clone).attr('title',data['guarded']);
              $('[data-class=guarded] abbr',clone).text(data['guarded'].match(/none/i) ? '' : data['guarded'].charAt(0).toUpperCase());
              $('[data-class=resource]',clone).text(data['guarded_what']);
            }
          }
          $('[data-class=author]',clone).text(data['author']);
          $('[data-class=date]',clone).text(new Date(data['date']).strftime('%Y-%m-%d, %H:%M:%S'));
          tempcont.push(clone);
        });
        $('#models tbody').append(tempcont);
      }
    },
    complete: function() {
      updating = false;
    }
  });
}

function show_dir(dir) {
  paint(dir,gstage);
  uidash_activate_tab($('ui-tab').first());
}

function search(term) {
  $.ajax({
    type: "GET",
    url: "server/" + gdir,
    data: { search: term, stage: gstage },
    success: function(res) {
      $('#searchresults tbody').empty();
      const rank = (data) => data.type == 'dir' ? 0 : (data['name_match'] ? 1 : 2);
      res.sort((a,b) => rank(a) - rank(b));
      let tempcont = [];
      $(res).each(function(k,data) {
        let pdir = data['path'].replace(/[^\/]*$/,'');
        var clone = document.importNode(document.querySelector('#searchresult').content,true);
        if (data.type == 'dir') {
          $('[data-class=name] a',clone).text(data['name'].replace(/\.dir$/,'') + '/');
          $('[data-class=name] a',clone).attr('href','javascript:show_dir("' + data['path'] + '")');
        } else {
          $('[data-class=name] a',clone).text(data['name']);
          $('[data-class=name] a',clone).attr('href','server/' + data['path'] + '/open?stage=' + gstage);
          $('[data-class=name] a',clone).attr('target','_blank');
        }
        $('[data-class=dir] a',clone).text('/' + pdir.replace(/\.dir/g,''));
        $('[data-class=dir] a',clone).attr('href','javascript:show_dir("' + pdir + '")');
        let found = [];
        if (data['name_match']) { found.push(data.type == 'dir' ? 'directory' : 'name'); }
        if (data['content_matches'] > 0) { found.push('content (' + data['content_matches'] + (data['content_matches'] == 1 ? ' time)' : ' times)')); }
        $('[data-class=found]',clone).text(found.join(', '));
        $('[data-class=author]',clone).text(data['author'] || data['creator']);
        $('[data-class=date]',clone).text(new Date(data['date']).strftime('%Y-%m-%d, %H:%M:%S'));
        tempcont.push(clone);
      });
      $('#searchresults tbody').append(tempcont);
    }
  });
}

function change_it(gdir,gstage) {
  window.location.href = window.location.pathname + '?stage=' + gstage + '&dir=' + gdir;
}

$(document).ready(function() {
  const queryString = window.location.search;
  const urlParams = new URLSearchParams(queryString);

  var shifts = []
  var default_view;

  $.ajax({
    type: "GET",
    url: "server/",
    data: { stages: 'default' },
    success: (r) => {
      default_view = r[0];
      console.log(default_view);

      gstage = urlParams.get('stage') || default_view;
      gdir = urlParams.get('dir') ? (urlParams.get('dir') + '/').replaceAll(/\/+/g,'/') : '';

      moma_init();

      $('ui-behind span').text(gstage);

      paint(gdir,gstage);
      setInterval(possibly_paint,1000);

      $.ajax({
        type: "GET",
        url: "server/",
        data: { stages: 'all' },
        success: (r) => {
          shifts = shifts.concat(r);
          shifts = shifts.filter(item => item !== gstage);
          if (shifts.length == 0) {
            $('ui-behind span').hide();
          }
        }
      });
    }
  });

  window.onpopstate = function(e){
    let d = e.state || { gstage: default_view, 'gdir': '' };
    paint(d.gdir,d.gstage,false);
  };

  $('ui-behind span').click((e) => {
    if (shifts.length > 0) {
      var menu = {};
      menu['Change to'] = [];
      shifts.forEach(ele => {
        menu['Change to'].push(
          {
            'label': ele,
            'function_call': change_it,
            'text_icon': '<i class="uidash-icon uidash-icon-value"></i>',
            'type': undefined,
            'class': 'capitalized',
            'params': [gdir,ele]
          }
        );
      });
      new CustomMenu(e).contextmenu(menu);
    }
  });

  $('#models').on('click','[data-class=model]',(e) => {
    mark_it($(e.currentTarget));
  });
  $('#models').on('click','th[data-class=special]',(e) => {
    var menu = {};
    var name = $(e.currentTarget).parents('tr').find('td[data-class=name]').attr('data-full-name');
    var dirs = new Set(selections.map(item => item.replace(/[^\/]*$/,''))).size;
    var head = 'Operations (' + selections.length + (selections.length == 1 ? ' entry' : ' entries') + ' in ' + dirs + (dirs == 1 ? ' dir' : ' dirs') + ' marked)';
    menu[head] = [
      {
        'label': 'Move all marked entries to the current directory',
        'function_call': move_all,
        'text_icon': '<i class="uidash-icon uidash-icon-move"></i>',
        'type': undefined,
        'params': []
      },
      {
        'label': 'Copy all marked entries to the current directory',
        'function_call': copy_all,
        'text_icon': '<i class="uidash-icon uidash-icon-copy"></i>',
        'type': undefined,
        'params': []
      },
      {
        'label': 'Delete all marked entries',
        'function_call': delete_all,
        'text_icon': '<i class="uidash-icon uidash-icon-delete"></i>',
        'type': undefined,
        'params': [$(e.currentTarget)]
      },
      {
        'label': 'Unmarked all marked entries',
        'function_call': unmark_all,
        'type': undefined,
        'text_icon': '<i class="uidash-icon uidash-icon-checkox"></i>',
        'params': []
      }
    ];
    if (shifts.length > 0) {
      menu['Shifting'] = [];
      shifts.forEach(ele => {
        menu['Shifting'].push(
          {
            'label': 'Shift all marked entries to ' + ele,
            'function_call': shift_all,
            'text_icon': '<i class="uidash-icon uidash-icon-shift"></i>',
            'type': undefined,
            'params': [ele]
          }
        );
      });
    }
    new CustomMenu(e).contextmenu(menu);
  });

  $(document).on('contextmenu',(e) => { e.preventDefault(); });
  $(document).on('mousedown',(e) => { $('#models tr.active').removeClass('active'); }); // CustomMenu closes on mousedown

  $('#models').on('click','td[data-class=ops]',ops_menu);
  $('#models').on('contextmenu','tbody tr',ops_menu);
  function ops_menu(e) {
    e.preventDefault();
    var menu = {};
    var name = $(e.currentTarget).closest('tr').find('td[data-class=name]').attr('data-full-name');
    var mark = $(e.currentTarget).closest('tr').find('td[data-class=model]');
    var is_model = mark.length > 0 ? true : false;
    var target = $(e.currentTarget).closest('tr').find('td[data-class=ops]'); // where the dialogues open
    menu['Operations'] = [
      {
        'label': 'Delete',
        'function_call': delete_it,
        'text_icon': '<i class="uidash-icon uidash-icon-delete"></i>',
        'type': undefined,
        'params': [name,target]
      },
      {
        'label': 'Rename',
        'function_call': rename_it,
        'type': undefined,
        'text_icon': '<i class="uidash-icon uidash-icon-rename"></i>',
        'params': [name,target]
      }
    ];
    if (name.match(/\.xml$/)) {
      menu['Operations'].unshift(
        {
          'label': 'Duplicate',
          'function_call': duplicate_it,
          'text_icon': '<i class="uidash-icon uidash-icon-copy"></i>',
          'type': undefined,
          'params': [name,target]
        }
      );
      menu['Copy Urls to Clipboard'] = [
        {
          'label': 'Model Url',
          'function_call': () => navigator.clipboard.writeText(new URL('server/' + gdir + name,window.location.href).href),
          'text_icon': '<i class="uidash-icon uidash-icon-copy"></i>',
          'type': undefined,
          'params': []
        },
        {
          'label': 'Force Instance Url',
          'function_call': () => navigator.clipboard.writeText(new URL('server/' + gdir + name + '/open-new?stage=' + gstage,window.location.href).href),
          'text_icon': '<i class="uidash-icon uidash-icon-copy"></i>',
          'type': undefined,
          'params': []
        }
      ];
    }
    if (is_model) {
      menu['Marking for Move/Copy/Delete'] = [
        {
          'label': mark.hasClass('selected') ? 'Unmark' : 'Mark',
          'function_call': mark_it,
          'text_icon': '<i class="uidash-icon uidash-icon-' + (mark.hasClass('selected') ? 'checkox' : 'checkox-checked') + '"></i>',
          'type': undefined,
          'params': [mark]
        }
      ];
    }
    if (shifts.length > 0 && is_model) {
      menu['Shifting'] = [];
      shifts.forEach(ele => {
        menu['Shifting'].push(
          {
            'label': 'Shift to ' + ele,
            'function_call': shift_it,
            'text_icon': '<i class="uidash-icon uidash-icon-shift"></i>',
            'type': undefined,
            'params': [name,ele]
          }
        );
      });
    }
    $(e.currentTarget).closest('tr').addClass('active');
    new CustomMenu(e).contextmenu(menu);
  }

  $('#newmod').on('submit',(e) => {
    $.ajax({
      type: "POST",
      url: "server/" + gdir,
      data: { stage: gstage, new: $("#newmod input[name=new]").val() },
      success: (r) => {
        uidash_activate_tab($('ui-tab').first());
      }
    });
    return false;
  });

  $('#newdir').on('submit',(e) => {
    $.ajax({
      type: "POST",
      url: "server/" + gdir,
      data: { dir: $("#newdir input[name=newdir]").val() },
      success: (r) => {
        uidash_activate_tab($('ui-tab').first());
      }
    });
    return false;
  });

  $('#search').on('submit',(e) => {
    search($("#search input[name=search]").val());
    return false;
  });
});
