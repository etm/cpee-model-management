var value_count = 100
var instances_loading = {}

function resource_update(ename) {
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

  var trace1 = {
    y: Array(value_count).fill(0),
    type: 'scatter',
    name: '% CPU'
  };

  var trace2 = {
    y: Array(value_count).fill(0),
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

  if (d.state == 'abandoned' || d.state == 'finished' || d.state == 'purged') {
    if ($('tr.sub[data-id=' + d.uuid + '] > td > table > tr').length > 0) {
      $('tr.text[data-id=' + d.uuid + ']').replaceWith($('tr.sub[data-id=' + d.uuid + '] > td > table > tr'))
    }
    $('[data-id=' + d.uuid + ']').remove()
    instances_striping(iname)
  } else if ($('tr.sub[data-id=' + d.uuid + ']').length == 0) {
    instance_add(iname,d.uuid,d.url,d.name,d.state,d.author,0,0,d.time,d.parent)
  } else {
    if ($('tr.sub[data-id=' + d.uuid + ']').attr('data-parent') != d.parent) {
      instance_place(iname,d.uuid,d.parent)
      instances_striping(iname)
    }
    instance_upd(d.uuid,d.name,d.state,d.author,0,0,d.time,d.parent)
  }
}

function instance_place(iname,uuid,parent) {
  const sub = $('tr.sub[data-id=' + uuid + ']')
  const text = $('tr.text[data-id=' + uuid + ']')
  const siblings = $('tr.sub[data-id="' + parent + '"] > td > table')
  sub.attr('data-parent',parent)
  if (siblings.length == 0) {
    $('#instances_' + iname).append(text,sub)
  } else {
    siblings.append(text,sub)
  }
}

function instance_upd(uuid,name,state,author,cpu,mem,time,parent) {
  if (name != "") {
    $('[data-id=' + uuid + '] > .name a').text(name)
    $('[data-id=' + uuid + '] > .name a').attr('title',name)
  }
  $('[data-id=' + uuid + '] > .state span.value').text(state)
  $('[data-id=' + uuid + '] > .state').attr('data-state',state)
  if (author != "") {
    $('[data-id=' + uuid + '] > .author').text(author)
  }
  $('[data-id=' + uuid + '] > .time').text((new Date(time * 1000)).strftime("%H:%M:%S (%b-%d)"))
  instance_res(uuid,cpu,mem)
}
function instance_res(uuid,cpu,mem) {
  $('[data-id=' + uuid + '] > .cpu').text(cpu.sprintf('%05.2f'))
  $('[data-id=' + uuid + '] > .mem').text(mem.sprintf('%05.2f'))
}
function instance_add(iname,uuid,url,name,state,author,cpu,mem,time,parent) {
  let inode = document.importNode($("#stats_instance")[0].content,true);
  $('.sub',inode).attr('id',uuid)
  $('.sub',inode).attr('data-id',uuid)
  $('.sub',inode).attr('data-parent',parent)
  $('.text',inode).attr('data-id',uuid)
  $('.text',inode).attr('data-url',url)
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
  $('tr.sub[data-parent=' + uuid + ']').each((i,e)=>{ instance_place(iname,$(e).attr('data-id'),uuid) })
  instances_striping(iname)
}

function instances_striping(iname) {
  let even = true
  $('#instances_' + iname + ' tr.text').removeClass('even')
  $('#instances_' + iname + ' tr.text').each((i,e)=>{
    if (even) {
      $(e).addClass('even')
    }
    even = (even == true ? false : true)
  })
}

function timer(ms) { return new Promise(res => setTimeout(res, ms)); }

function instances_init(ename) {
  const iname = ename.replace(/[^a-z0-9A-Z]/g,'-').replace(/-$/,'')
  let inode = document.importNode($("#stats_instances")[0].content,true);
  $('.stats_title',inode).text($('.stats_title',inode).text() + ename)
  $('table',inode).attr('id','instances_'+iname)
  $('table',inode).attr('data-engine',ename)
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

function resource_paint(iname,data,count) {
  count[iname]++;
  Plotly.extendTraces('resource_utilization_plot_' + iname, {y: [[data.cpu_usage], [(data.mem_total-data.mem_available)/data.mem_total * 100]]}, [0,1], value_count)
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
    $('#instances table[data-engine]').each((i,e)=>{ instances_load($(e).attr('data-engine')) })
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
