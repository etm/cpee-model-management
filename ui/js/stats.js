var value_count = 100
var instances_loading = {}
var resource_times = {}
var resource_update_interval = 1000
var resource_updates = {}

// at most one request per engine and interval; calls in between lead to one more request at the end of the interval
function resource_update(ename) {
  if (resource_updates[ename]) {
    resource_updates[ename].again = true
    return
  }
  resource_updates[ename] = { again: false }
  setTimeout(()=>{
    const again = resource_updates[ename].again
    delete resource_updates[ename]
    if (again) { resource_update(ename) }
  },resource_update_interval)
  resource_load(ename)
}

function resource_load(ename) {
  var iname = ename.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
  $.get('server/dash/stats/',{ engine: ename },function(data){
    $('#resource_utilization_text_' + iname + ' .total_created').text(data.total_created)
    $('#resource_utilization_text_' + iname + ' .total_finished').text(data.total_finished)
    $('#resource_utilization_text_' + iname + ' .total_abandoned').text(data.total_abandoned)
    $('#resource_utilization_text_' + iname + ' .current_ready').text(data.ready)
    $('#resource_utilization_text_' + iname + ' .current_running').text(data.running)
    $('#resource_utilization_text_' + iname + ' .current_stopped').text(data.stopped)
  });
}

function resource_add(ename) {
  let inode = document.importNode($("#stats_engine")[0].content,true);
  var iname = ename.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
  $('.stats_title',inode).text($('.stats_title',inode).text() + ename)
  $('.stats_plot',inode).attr('id','resource_utilization_plot_'+iname)
  $('.stats_text',inode).attr('id','resource_utilization_text_'+iname)
  $('.stats_text',inode).attr('data-engine',ename)

  $('#resources').append(inode)

  resource_update(ename);

  resource_times[iname] = Array(value_count).fill(null)

  var trace1 = {
    y: Array(value_count).fill(0),
    text: resource_ago(iname),
    hovertemplate: 'CPU: %{y:.1f}%<br>%{text}<extra></extra>',
    type: 'scatter',
    name: '% CPU'
  };

  var trace2 = {
    y: Array(value_count).fill(0),
    text: resource_ago(iname),
    hovertemplate: 'Mem Used: %{y:.1f}%<br>%{text}<extra></extra>',
    type: 'scatter',
    name: '% Mem Used'
  };

  var layout = {
    margin: {t:0,r:0,b:0,l:20},
    height: 200,
    yaxis: {
      range: [-5, 105]
    },
    xaxis: {
      showticklabels: false,
      fixedrange: true
    }
  };

  var data = [trace1, trace2];

  Plotly.newPlot('resource_utilization_plot_' + iname, data, layout, {displayModeBar: false});

  const plot = $('#resource_utilization_plot_' + iname)[0]
  new ResizeObserver(()=>{ if (plot.clientWidth > 0) { Plotly.Plots.resize(plot) } }).observe(plot)
}

function instance_change(d) {
  const ename = d.engine
  const iname = d.engine.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')

  const node = $('.instance[data-id=' + d.uuid + ']')

  if (d.state == 'abandoned' || d.state == 'finished' || d.state == 'purged') {
    node.remove()
    instance_tree(d.uuid).each((i,e)=>{ instance_path(e,$(e).attr('data-path').split(' ').filter((p)=>{ return p != d.uuid })) })
  } else if (node.length == 0) {
    instance_add(iname,d.uuid,d.url,d.name,d.state,d.author,0,0,d.time,d.parent)
  } else {
    if (node.attr('data-parent') != d.parent) {
      instance_place(iname,d.uuid,d.parent)
    }
    instance_upd(d.uuid,d.name,d.state,d.author,0,0,d.time,d.parent)
  }
}

// the tree is a flat list, data-path has the ids of all ancestors and the instance itself
function instance_path(ele,path) {
  $(ele).attr('data-path',path.join(' '))
  ele.style.setProperty('--depth',path.length - 1)
}

// the instance and all its descendants
function instance_tree(uuid) {
  return $('.instance[data-path~="' + uuid + '"]')
}

function instance_place(iname,uuid,parent) {
  $('.instance[data-id=' + uuid + ']').attr('data-parent',parent)
  const tree = instance_tree(uuid).detach()
  const ppath = $('.instance[data-id="' + parent + '"]').attr('data-path')
  const ancestors = ppath ? ppath.split(' ') : []
  tree.each((i,e)=>{
    const path = $(e).attr('data-path').split(' ')
    instance_path(e,ancestors.concat(path.slice(path.indexOf(uuid))))
  })
  if (ppath) {
    instance_tree(parent).last().after(tree)
  } else {
    $('#instances_' + iname).append(tree)
  }
}

function instance_upd(uuid,name,state,author,cpu,mem,time,parent) {
  const text = $('.instance[data-id=' + uuid + '] > .text')
  if (name != "") {
    $('.name a',text).text(name)
    $('.name a',text).attr('title',name)
  }
  $('.state span.value',text).text(state)
  $('.state',text).attr('data-state',state)
  if (author != "") {
    $('.author',text).text(author)
  }
  $('.time',text).text((new Date(time * 1000)).strftime("%H:%M:%S (%b-%d)"))
  instance_res(uuid,cpu,mem)
}
function instance_res(uuid,cpu,mem) {
  const text = $('.instance[data-id=' + uuid + '] > .text')
  $('.cpu',text).text(cpu.sprintf('%05.2f'))
  $('.mem',text).text(mem.sprintf('%05.2f'))
}
function instance_add(iname,uuid,url,name,state,author,cpu,mem,time,parent) {
  let inode = document.importNode($("#stats_instance")[0].content,true);
  $('.instance',inode).attr('id',uuid)
  $('.instance',inode).attr('data-id',uuid)
  $('.instance',inode).attr('data-parent',parent)
  $('.instance',inode).attr('data-path',uuid)
  $('.instance',inode).attr('data-url',url)
  $('.name a',inode).attr('href','server/dash/show?url=' + url)
  $('.num span',inode).text(url.split(/[\\/]/).pop())
  if (name != "") {
    $('.name a',inode).text(name)
    $('.name a',inode).attr('title',name)
  }
  $('.state span.value',inode).text(state)
  $('.state',inode).attr('data-state',state)
  if (author != "") {
    $('.author',inode).text(author)
  }
  $('.cpu',inode).text(cpu.sprintf('%05.2f'))
  $('.mem',inode).text(mem.sprintf('%05.2f'))
  $('.time',inode).text((new Date(time * 1000)).strftime("%H:%M:%S (%b-%d)"))
  $('#instances_' + iname).append(inode)
  instance_place(iname,uuid,parent)
  $('.instance[data-parent=' + uuid + ']').each((i,e)=>{ instance_place(iname,$(e).attr('data-id'),uuid) })
}

function timer(ms) { return new Promise(res => setTimeout(res, ms)); }

function instances_init(ename) {
  const iname = ename.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
  let inode = document.importNode($("#stats_instances")[0].content,true);
  $('.stats_title',inode).text($('.stats_title',inode).text() + ename)
  $('.instances',inode).attr('id','instances_'+iname)
  $('.instances',inode).attr('data-engine',ename)
  $('#instances').append(inode)
  instances_load(ename)
}

function instances_load(ename) {
  const iname = ename.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
  instances_loading[iname] = []
  $.ajax({
    type: "GET",
    url: 'server/dash/instances',
    data: { engine: ename },
    success: (result) => {
      $('#instances_' + iname).empty()
      $('instance',result).each(async (i,ele)=>{
        const e = $(ele);
        setTimeout(()=>{instance_add(iname,e.attr('uuid'),e.attr('url'),e.attr('name'),e.attr('state'),e.attr('author'),e.attr('cpu'),e.attr('mem'),e.attr('time'),e.attr('parent'))},0)
      })
    },
    complete: () => {
      setTimeout(()=>{
        const events = instances_loading[iname] || []
        delete instances_loading[iname]
        events.forEach(instance_change)
      },0)
    }
  })
}

function resource_ago(iname) {
  const now = Date.now()
  return resource_times[iname].map((t)=>{
    if (t == null) { return 'no data yet' }
    return Math.round((now - t) / 1000) + 's ago'
  })
}

function resource_paint(iname,data,count) {
  count[iname]++;
  const plot = $('#resource_utilization_plot_' + iname)[0]
  const cpu = plot.data[0].y.slice(1).concat(data.cpu_usage)
  const mem = plot.data[1].y.slice(1).concat((data.mem_total-data.mem_available)/data.mem_total * 100)
  resource_times[iname] = resource_times[iname].slice(1).concat(Date.now())
  const ago = resource_ago(iname)
  Plotly.restyle(plot, {y: [cpu, mem], text: [ago, ago]}, [0,1])
  // Plotly.relayout('resource_utilization_plot_' + iname, {
  //   xaxis: {
  //     range: [count[iname]-value_count,count[iname]],
  //     showticklabels: false,
  //     fixedrange: true
  //   }
  // });
}

function stats_init() {
  let es = new EventSource('server/dash/events/');
  let count = {};
  es.onopen = function() {
    console.log('stats open');
    $('#instances .instances[data-engine]').each((i,e)=>{ instances_load($(e).attr('data-engine')) })
    $('#resources .stats_text[data-engine]').each((i,e)=>{ resource_update($(e).attr('data-engine')) })
  };
  es.onmessage = function(e) {
    let data = JSON.parse(e.data)
    const iname = data.engine.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
    if ($('#instances').length > 0) {
      if ($('#instances_' + iname).length == 0) {
        instances_init(data.engine);
      }
    }
    if (data.topic == "node" && data.event == "resource_utilization") {
      if ($('#resources').length > 0) {
        if ($('#resource_utilization_plot_' + iname).length == 0) {
          resource_add(data.engine);
          count[iname] = value_count;
        }
        resource_paint(iname,data,count)
      }
    } else if (data.topic == "state" && data.event == "change") {
      if ($('#resources').length > 0) {
        resource_update(data.engine)
      }
      if (instances_loading[iname]) {
        instances_loading[iname].push(data)
      } else if ($('#instances').length > 0) {
        instance_change(data)
      }
    } else if (data.topic == "status" && data.event == "resource_utilization") {
      if ($('#instances').length > 0) {
        instance_res(data.uuid,data.cpu,data.mem)
      }
    } else {
      console.log(data);
    }
  };
  es.onerror = function() {
    console.log('stats error');
    setTimeout(function(){ if (es.readyState == 2) { stats_init() } }, 5000);
  }
}

$(document).ready(function() {
  stats_init();
  $('#instances').on('click','.abandon',function(e){
    const par = $(e.target).parents('[data-url]').first()
    $.ajax({
      type: "PUT",
      url: 'server/dash/abandon',
      data: { url: par.attr('data-url') }
    })
  })
});
